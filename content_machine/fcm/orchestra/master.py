"""MASTER-AGENT: koordiniert alle Fach-Agenten, verteilt Aufgaben, prüft Ergebnisse, startet
Korrekturschleifen und sorgt dafür, dass kein Schritt vergessen wird.

Workflow pro Durchlauf (python -m fcm run --account <id>):

   1 trends          Trend-Agent: Trends + Ideen (Account-Quellen, TikTok Research API wenn freigeschaltet)
   2 ideen_bewerten  Viralitäts-Agent: jede Idee 1–100, schwache werden abgelehnt
   3 auswahl         beste Ideen wählen (Ersatz-Ideen für Korrekturschleifen)
   ── pro Video ──
   4 skript          Skript-Agent (Warteschlange/Claude-Agent → LLM → Offline-Fakten) ⇄ Viralitäts-Agent
                       Schleife: Score < Ziel → überarbeiten (max. N) → Hook-Varianten A/B → sonst nächste Idee
   5 voiceover       Voice-Agent
   6 material        Visual-Agent
   7 schnitt         Editor-Agent (Sound, Animation, 9:16-Export)
   8 finish          Untertitel/Effekte/Musik geprüft (Wortzeiten, SFX-Quelle, Musikrechte)
   9 qa              QA-Agent: Prüfen → Auto-Fix → bei Fehlern Neu-Rendern (max. N) → sonst blockiert
  10 seo             SEO-Agent: Caption/Hashtags final + Text-Gate
  11 posting         Posting-Agent: Termin, Duplikat-Schutz, Veröffentlichen nur mit Berechtigung
   ── Abschluss ──
  12 performance     Performance-Agent: echte Kennzahlen importieren
  13 lernen          Optimierungs-Agent: Playbook + Strategie → an alle Agenten

Zustand: data/accounts/<acc>/runs/<run_id>/state.json (jeder Schritt: status, Versuche, Details),
Nachrichten: messages.jsonl, Bericht: report.md. Am Ende prüft verify(), dass jeder Schritt einen
Endstatus hat (done | failed | skipped | blocked | waiting_for_agent) – sonst ist der Lauf „unvollständig“.
"""
from __future__ import annotations

import datetime as dt
import time
import traceback
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

from ..accounts import Account, load_account
from ..analytics.store import Store
from ..config import Cfg, load_config
from ..learning.optimizer import load_playbook
from ..pipeline import Pipeline
from ..util import FcmError, log, read_json, write_json
from .agents import (EditorAgent, NeedsAgent, OptimizerAgent, PerformanceAgent, PostingAgent, QAAgent, Rejected,
                     ScriptAgent, SEOAgent, TrendAgent, ViralityAgent, VisualAgent, VoiceAgent)
from .bus import Bus, Message, run_dir

RUN_STEPS = ["trends", "ideen_bewerten", "auswahl"]
VIDEO_STEPS = ["skript", "voiceover", "material", "schnitt", "finish", "qa", "seo", "posting"]
END_STEPS = ["performance", "lernen"]
TERMINAL = ("done", "failed", "skipped", "blocked", "waiting_for_agent")
LABELS = {"trends": "1 Trends recherchieren", "ideen_bewerten": "2 Ideen bewerten", "auswahl": "3 Ideen auswählen",
          "skript": "4 Skript", "voiceover": "5 Voice-over", "material": "6 Videomaterial", "schnitt": "7 Schnitt",
          "finish": "8 Untertitel/Effekte/Musik", "qa": "9 Qualitätskontrolle", "seo": "10 Caption & Hashtags",
          "posting": "11 Veröffentlichung planen", "performance": "12 Performance analysieren",
          "lernen": "13 Lernen & verbessern"}


class StepFailed(FcmError):
    pass


def _now() -> str:
    return dt.datetime.now().isoformat(timespec="seconds")


class Master:
    name = "master-agent"

    def __init__(self, account: str | Account, base_cfg: Optional[Cfg] = None, store: Optional[Store] = None,
                 fast: bool = False, approve_posting: bool = False, run_id: Optional[str] = None) -> None:
        self.acc = account if isinstance(account, Account) else load_account(account)
        self.base = base_cfg or load_config()
        self.cfg = self.acc.cfg(self.base)
        if fast:
            self.cfg["render"]["preset"] = "veryfast"
        self.store = store or Store()
        self.approve = approve_posting
        self.run_id = run_id or dt.datetime.now().strftime("%Y%m%d_%H%M%S")
        self.dir = run_dir(self.acc.id, self.run_id)
        self.dir.mkdir(parents=True, exist_ok=True)
        self.bus = Bus(self.store, self.dir)
        self.playbook = load_playbook(self.acc.id)
        self.state: Dict[str, Any] = {"run_id": self.run_id, "account": self.acc.id, "format": self.acc["format"],
                                      "started": _now(), "status": "running",
                                      "steps": {s: {"status": "pending"} for s in RUN_STEPS + END_STEPS}, "videos": []}
        a = {c.name: c(self) for c in (TrendAgent, ViralityAgent, ScriptAgent, VoiceAgent, VisualAgent, EditorAgent,
                                         SEOAgent, QAAgent, PostingAgent, PerformanceAgent, OptimizerAgent)}
        self.agents = a
        self.trend, self.viral, self.writer = a["trend-researcher"], a["virality-analyst"], a["script-writer"]
        self.voice, self.visual, self.editor = a["voiceover-producer"], a["image-generator"], a["video-editor"]
        self.seo, self.qa, self.poster = a["seo-optimizer"], a["qa-controller"], a["posting-agent"]
        self.perf, self.opt = a["performance-analyst"], a["optimization-agent"]

    # ---------------------------------------------------------- Infrastruktur
    def save(self) -> None:
        write_json(self.dir / "state.json", self.state)

    def send(self, to: str, kind: str, subject: str, payload: Optional[Dict] = None) -> None:
        self.bus.send(Message(self.name, to, kind, subject, payload or {}, self.run_id, self.acc.id))

    def step(self, holder: Dict, name: str, fn: Callable[[], Any], agent: str, retries: int = 1,
             summary: Optional[Callable[[Any], Any]] = None) -> Any:
        """Führt einen Schritt mit Statusverfolgung, Wiederholung bei Fehlern und Bus-Nachrichten aus."""
        st = holder["steps"].setdefault(name, {})
        st.update(status="running", started=_now(), agent=agent, attempts=0)
        self.save()
        self.send(agent, "task", LABELS.get(name, name), {"video": holder.get("idea", {}).get("title") if holder is not self.state else None})
        last: Optional[BaseException] = None
        for attempt in range(retries + 1):
            st["attempts"] = attempt + 1
            t0 = time.time()
            try:
                out = fn()
                st.update(status="done", ended=_now(), seconds=round(time.time() - t0, 1))
                if summary:
                    st["result"] = summary(out)
                self.bus.send(Message(agent, self.name, "result", LABELS.get(name, name), {"result": st.get("result")},
                                      self.run_id, self.acc.id))
                self.save()
                return out
            except (NeedsAgent, Rejected):
                raise
            except Exception as exc:
                last = exc
                log.warning("%s: Versuch %d fehlgeschlagen: %s", name, attempt + 1, exc)
                self.bus.send(Message(agent, self.name, "error", f"{name} fehlgeschlagen",
                                      {"error": str(exc)[:500], "attempt": attempt + 1,
                                       "trace": traceback.format_exc()[-1500:]}, self.run_id, self.acc.id))
        st.update(status="failed", ended=_now(), detail=str(last)[:500])
        self.save()
        raise StepFailed(f"{name}: {last}")

    def mark(self, holder: Dict, name: str, status: str, detail: str = "") -> None:
        holder["steps"].setdefault(name, {}).update(status=status, ended=_now(), detail=detail)
        self.save()

    # ---------------------------------------------------------- Ablauf
    def run(self, count: Optional[int] = None) -> Dict:
        count = int(count or self.acc["production"]["videos_per_run"])
        log.info("MASTER: Account %s (%s), %d Video(s), Lauf %s", self.acc.id, self.acc["format"], count, self.run_id)
        try:
            candidates = self.plan(count)
            produced = waiting = 0
            for idea in candidates:
                if produced >= count:
                    break
                v = self.produce_one(idea)
                if v["status"] in ("ready", "scheduled", "published", "blocked"):
                    produced += 1
                elif v["status"] == "waiting_for_agent":
                    waiting += 1
                    # Story: ein Auftrag reicht. Erklärvideo: nächste Idee probieren (max. 3 offene Aufträge)
                    if self.acc["format"] == "story" or waiting >= 3:
                        break
        except StepFailed as exc:
            log.error("MASTER: Lauf-Schritt fehlgeschlagen: %s", exc)
            for n in RUN_STEPS:                       # Folgeschritte sauber abschließen, nichts bleibt offen
                if self.state["steps"][n]["status"] in ("pending", "running"):
                    self.mark(self.state, n, "skipped", f"übersprungen wegen: {exc}"[:200])
            self.state["abort_reason"] = str(exc)
        self.finish()
        return self.state

    def plan(self, count: int) -> List[Dict]:
        S = self.state
        if self.acc["format"] == "story":
            # Story-Themen erfindet der Claude-Agent story-writer; Trends dienen ihm als Inspiration
            try:
                res = self.step(S, "trends", self.trend.run, "trend-researcher",
                                summary=lambda r: {k: r[k] for k in ("idea_count", "sources_ok", "top")})
                top = res["top"]
            except StepFailed:
                top = []
            self.mark(S, "ideen_bewerten", "skipped", "Story-Format: bewertet wird das fertige story.json (Story-Check)")
            ideas = [{"title": f"POV-Story {i + 1}", "angle": "", "category": "Story", "inspiration": top}
                     for i in range(count)]
            self.mark(S, "auswahl", "done", f"{count} Story-Slot(s)")
            return ideas
        res = self.step(S, "trends", self.trend.run, "trend-researcher",
                        summary=lambda r: {k: r[k] for k in ("idea_count", "sources_ok", "skipped_sources", "top")})
        rated = self.step(S, "ideen_bewerten", lambda: self.viral.rate_ideas(res["ideas"][:40]), "virality-analyst",
                          summary=lambda r: {"bewertet": len(r), "top": [(x["title"], x["score"]) for x in r[:5]]})
        thr = float(self.acc["production"]["min_idea_score"])
        ok = [r for r in rated if r["score"] >= thr]
        n = max(count, int(self.acc["production"]["max_idea_candidates"]))

        def select():
            if not ok:
                raise FcmError(f"keine Idee über {thr:.0f} – beste: {rated[0]['title']} ({rated[0]['score']})")
            src = {i["title"]: i for i in res["ideas"]}
            # Ideen, die sofort produzierbar sind (Agent-Skript in der Warteschlange, LLM oder belegte Fakten),
            # kommen zuerst – die anderen gehen als Auftrag an den Claude-Agenten script-writer.
            from ..agents.scriptwriter import llm_available
            from ..research.facts import local_facts
            ready = bool(self.writer.from_queue()) or llm_available(self.cfg)
            out = []
            for r in ok[:n * 3]:
                item = {**src.get(r["title"], {}), **r}
                item["producible"] = ready or len(local_facts(r["title"], self.acc.id)[0]) >= 3
                out.append(item)
            out.sort(key=lambda x: (not x["producible"], -x["score"]))
            return out[:n]
        return self.step(S, "auswahl", select, "master-agent", retries=0,
                         summary=lambda r: [f"{x['title']} ({x['score']}{', sofort produzierbar' if x['producible'] else ''})" for x in r])

    # ---------------------------------------------------------- ein Video
    def produce_one(self, idea: Dict) -> Dict:
        v: Dict[str, Any] = {"idea": {k: idea.get(k) for k in ("title", "angle", "category", "score")},
                             "steps": {s: {"status": "pending"} for s in VIDEO_STEPS}, "status": "running"}
        self.state["videos"].append(v)
        self.save()
        try:
            if self.acc["format"] == "story":
                self._story(v, idea)
            else:
                self._explainer(v, idea)
        except NeedsAgent as na:
            self.mark(v, "skript", "waiting_for_agent", na.task)
            for s in VIDEO_STEPS[1:]:
                self.mark(v, s, "skipped", "wartet auf Skript")
            self.send(na.agent, "task", "Skript benötigt", {"task": na.task, **na.payload})
            v["status"] = "waiting_for_agent"
            log.info("MASTER: wartet auf Claude-Agent %s – %s", na.agent, na.task)
        except Rejected as rj:
            v["status"] = "rejected"
            v["reason"] = str(rj)
            for s, st in v["steps"].items():
                if st["status"] in ("pending", "running"):
                    self.mark(v, s, "skipped", "Idee abgelehnt")
        except StepFailed as exc:
            v["status"] = "failed"
            v["reason"] = str(exc)
            for s, st in v["steps"].items():
                if st["status"] in ("pending", "running"):
                    self.mark(v, s, "skipped", f"abgebrochen: {exc}"[:200])
        self.save()
        return v

    def _script_loop(self, v: Dict, idea: Dict, ctx, pipe: Pipeline):
        """Skript schreiben ⇄ bewerten. Korrekturschleife + A/B-Hook-Varianten. Unter Ziel → Ablehnung."""
        target = float(self.acc["production"]["min_virality_score"])
        rounds = int(self.acc["production"]["max_script_rounds"])
        st = v["steps"]["skript"]
        st.update(status="running", started=_now(), agent="script")
        self.send("script-writer", "task", "4 Skript", {"idea": idea.get("angle") or idea["title"]})
        try:
            got = self.writer.write(idea)
        except NeedsAgent:
            raise
        except Exception as exc:
            st.update(status="failed", detail=str(exc)[:300])
            raise StepFailed(f"skript: {exc}")
        script = got["script"]
        if got.get("queue_file"):                    # fertiges Agenten-Skript: dessen Titel gilt
            v["idea"]["title"] = script.title or script.topic
        from ..research.facts import topic_match
        ok, _ = topic_match(idea.get("angle") or idea["title"], " ".join(x.text for x in script.scenes[1:]))
        if not ok and not got.get("queue_file"):
            st.update(status="failed", ended=_now(), detail="Inhalt passt nicht zum Thema")
            raise Rejected("Skript-Inhalt passt nicht zum Thema")
        history = []
        rep = self.viral.rate_script(script)
        history.append({"round": 0, "score": rep["score"], "source": got["source"]})
        for r in range(rounds):
            if rep["score"] >= target:
                break
            self.bus.send(Message("virality-analyst", "script-writer", "reject", f"Score {rep['score']:.0f} < {target:.0f}",
                                  {"issues": rep["issues"], "suggestions": rep["suggestions"]}, self.run_id, self.acc.id))
            script = self.writer.improve(script, rep, idea.get("angle") or idea["title"])
            rep = self.viral.rate_script(script)
            history.append({"round": r + 1, "score": rep["score"], "source": "überarbeitet"})
        variants = self.writer.variants(script, self.viral)
        best = variants[0] if variants else None
        if best and best["score"] > rep["score"] + 0.5:
            from ..agents.scriptwriter import with_hook
            script = with_hook(script, best["hook"], best["style"])
            rep = self.viral.rate_script(script)
            history.append({"round": "A/B", "score": rep["score"], "source": f"Hook-Variante {best['style']}"})
        st["history"] = history
        st["ab_variants"] = variants
        if rep["score"] < target:
            st.update(status="failed", ended=_now(), detail=f"Viralität {rep['score']:.0f} < {target:.0f} nach "
                                                             f"{rounds} Überarbeitungen")
            self.bus.send(Message("virality-analyst", self.name, "reject", "Skript abgelehnt",
                                  {"idea": idea["title"], "score": rep["score"], "issues": rep["issues"]},
                                  self.run_id, self.acc.id))
            if got.get("queue_file"):
                self.writer.consume(got["queue_file"])
            raise Rejected(f"Skript unter Viralitäts-Ziel ({rep['score']:.0f}/{target:.0f})", rep)
        if got.get("queue_file"):
            self.writer.consume(got["queue_file"])
        pipe.step_script(ctx, idea.get("angle") or idea["title"], script=script)
        ctx.rep = rep["report"]
        ctx.ab_variants = variants
        write_json(ctx.work / "virality.json", rep["report"])
        st.update(status="done", ended=_now(), result={"score": rep["score"], "source": got["source"],
                                                        "hook": script.scenes[0].text, "rounds": len(history) - 1})
        self.save()
        return script

    def _explainer(self, v: Dict, idea: Dict) -> None:
        pipe = Pipeline(self.cfg, self.store, account=self.acc.id)
        ctx = pipe.step_prepare(learn=True)
        v["work"] = str(ctx.work)
        self._script_loop(v, idea, ctx, pipe)
        qa_rounds = int(self.acc["production"]["max_qa_rounds"])
        for qround in range(qa_rounds + 1):
            self.step(v, "voiceover", lambda: self.voice.run(pipe, ctx), "voiceover-producer", summary=lambda r: r)
            if qround == 0:
                self.step(v, "material", lambda: self.visual.run(pipe, ctx), "image-generator", summary=lambda r: r)
            self.step(v, "schnitt", lambda: self.editor.run(pipe, ctx), "video-editor", summary=lambda r: r)
            self.step(v, "finish", lambda: self._finish_check(ctx), "video-editor", retries=0, summary=lambda r: r)
            self.step(v, "seo", lambda: self.seo.explainer(pipe, ctx), "seo-optimizer",
                      summary=lambda p: {"caption": p["tiktok"]["caption"][:120], "hashtags": p["tiktok"]["hashtags"]})
            rep = self.step(v, "qa", lambda: self.qa.run(ctx.video, ctx.package, ctx.script.full_text,
                                                         ctx.out_dir / "cover.jpg"), "qa-controller",
                            summary=lambda r: {"passed": r.passed, "fail": [c.name for c in r.failures],
                                               "warn": [c.name for c in r.warnings], "auto_fix": r.fixes_applied,
                                               "round": qround + 1})
            if rep.passed and not any(c.name == "pausen" for c in rep.warnings):
                break
            if rep.passed:                                       # nur Pausen-Hinweis: einmal straffen
                if qround == 0:
                    self.editor.tighten()
                    self.send("video-editor", "fix", "Pausen kürzen und neu schneiden", {})
                    continue
                break
            fixable = {c.fix for c in rep.failures}
            if qround < qa_rounds and fixable & {"rerender", "edit:pausen_kuerzen", "loudness", "cover"}:
                self.send("video-editor", "fix", f"Neu rendern (QA-Runde {qround + 2})", {"fails": list(fixable)})
                continue
            self.mark(v, "posting", "blocked", "QA nicht bestanden: " + ", ".join(c.name for c in rep.failures))
            v["status"] = "blocked"
            v["video"] = str(ctx.video)
            pipe.step_register(ctx)
            return
        pipe.step_register(ctx)
        v["video"] = str(ctx.video)
        gate = self.qa.gate_text(ctx.package, ctx.script.full_text)
        if gate:
            self.mark(v, "posting", "blocked", "Text-Gate: " + ", ".join(c.name for c in gate))
            v["status"] = "blocked"
            return
        post = self.step(v, "posting", lambda: self.poster.run(ctx.video, ctx.package, ctx.out_dir / "cover.jpg",
                                                                self.approve), "posting-agent", retries=0, summary=lambda r: r)
        v["status"] = "published" if post["published_now"] and any(p.get("status") == "processing" for p in post["published_now"]) \
            else "scheduled" if post["status"] in ("ready_manual", "awaiting_approval") else "ready"

    def _finish_check(self, ctx) -> Dict:
        """Schritt 8: Untertitel, Effekte, Musik vorhanden und plausibel."""
        words = ctx.plan["words"]
        problems = []
        if not words:
            problems.append("keine Untertitel-Wörter")
        if words and words[-1]["end"] > ctx.vt.duration + 0.5:
            problems.append("Untertitel länger als Ton")
        if ctx.mixinfo.get("music_source") not in ("synth", "licensed", "none"):
            problems.append(f"Musik ohne Lizenznachweis ({ctx.mixinfo.get('music_source')})")
        if problems:
            raise FcmError("; ".join(problems))
        return {"untertitel_woerter": len(words), "sfx": ctx.mixinfo.get("sfx_provider"),
                "musik": f"{ctx.mixinfo.get('music_mood')} ({ctx.mixinfo.get('music_source')})"}

    def _story(self, v: Dict, idea: Dict) -> None:
        from ..story.produce import produce
        q = self.writer.from_queue()
        if not q:
            raise NeedsAgent("story-writer", "Neue POV-Story (story.json) schreiben, mit story-virality-analyst prüfen "
                             f"und in {self.acc.dir('queue')} ablegen", {"inspiration": idea.get("inspiration", []),
                                                                         "queue_dir": str(self.acc.dir("queue"))})
        story = read_json(q)
        v["idea"]["title"] = story.get("title")
        target = float(self.acc["production"]["min_virality_score"])

        def check():
            r = self.viral.rate_story(story)
            if r["score"] < target:
                self.bus.send(Message("virality-analyst", "story-writer", "reject", f"Story-Score {r['score']} < {target:.0f}",
                                      {"issues": r["issues"], "file": str(q)}, self.run_id, self.acc.id))
                self.writer.consume(q)
                raise Rejected(f"Story unter Viralitäts-Ziel ({r['score']}/{target:.0f})", r)
            return r
        try:
            r = self.step(v, "skript", check, "virality-analyst", retries=0, summary=lambda r: {"score": r["score"],
                                                                                         "issues": r["issues"][:4]})
        except Rejected:
            self.mark(v, "skript", "failed", "Story-Check unter Ziel – zurück an story-writer")
            raise
        info = self.step(v, "voiceover", lambda: produce(q, self.cfg, fast=self.cfg["render"]["preset"] == "veryfast"),
                         "video-editor", retries=0, summary=lambda i: {"video": i["video"], "duration": i["duration"],
                                                                       "voices": i["voices"]})
        self.writer.consume(q)
        video = Path(info["video"])
        out = video.parent
        for s in ("material", "schnitt", "finish"):
            self.mark(v, s, "done", "Story-Renderer (Comic-Kulissen, Lippensync, SFX, Musik, Untertitel)")
        pkg = self.step(v, "seo", lambda: self.seo.story(story, out, info), "seo-optimizer",
                        summary=lambda p: {"caption": p["tiktok"]["caption"][:120]})
        names = {w for c in story.get("characters", {}).values() for w in str(c.get("name", "")).split()}
        text = " ".join(l["text"] for sh in story["shots"] for l in sh.get("lines", []))
        rep = self.step(v, "qa", lambda: self.qa.run(video, pkg, text, out / "cover.jpg", names), "qa-controller",
                        summary=lambda r: {"passed": r.passed, "fail": [c.name for c in r.failures],
                                           "warn": [c.name for c in r.warnings], "auto_fix": r.fixes_applied})
        v["video"] = str(video)
        self.store.add_video(pkg["fcm_id"], created=_now(), title=story.get("title"), topic="story", category="Story",
                             hook_style="story", duration=info["duration"], virality=r["score"],
                             features=pkg["features"], path=str(video), run_dir=str(out), account=self.acc.id)
        if not rep.passed:
            self.mark(v, "posting", "blocked", "QA nicht bestanden: " + ", ".join(c.name for c in rep.failures))
            v["status"] = "blocked"
            return
        post = self.step(v, "posting", lambda: self.poster.run(video, pkg, out / "cover.jpg", self.approve), "posting-agent",
                         retries=0, summary=lambda r: r)
        v["status"] = "scheduled" if post["status"] in ("ready_manual", "awaiting_approval") else "ready"

    # ---------------------------------------------------------- Abschluss
    def finish(self) -> None:
        S = self.state
        for name, agent, fn in (("performance", "performance-analyst", self.perf.run), ("lernen", "optimization-agent", self.opt.run)):
            try:
                self.step(S, name, fn, agent, retries=0, summary=lambda r: r)
            except StepFailed:
                pass
        if S["steps"]["performance"].get("result", {}).get("videos_with_data", 0) == 0:
            S["steps"]["lernen"]["detail"] = "keine echten Kennzahlen – Strategie unverändert (nichts erfunden)"
        S["verification"] = self.verify()
        S["status"] = "complete" if S["verification"]["complete"] else "incomplete"
        S["ended"] = _now()
        self.save()
        self.report()
        log.info("MASTER: Lauf %s %s – %s", self.run_id, S["status"],
                 ", ".join(f"{x['idea'].get('title')}: {x['status']}" for x in S["videos"]) or "keine Videos")

    def verify(self) -> Dict:
        """Kein Schritt vergessen: jeder Lauf- und Video-Schritt muss einen Endstatus haben."""
        open_steps = [n for n, s in self.state["steps"].items() if s["status"] not in TERMINAL]
        for i, v in enumerate(self.state["videos"]):
            open_steps += [f"video{i + 1}.{n}" for n, s in v["steps"].items() if s["status"] not in TERMINAL]
            missing = [s for s in VIDEO_STEPS if s not in v["steps"]]
            open_steps += [f"video{i + 1}.{m} (fehlt)" for m in missing]
        if not self.state["videos"] and not self.state.get("abort_reason"):
            open_steps.append("keine Videos bearbeitet")
        return {"complete": not open_steps, "open": open_steps, "checked_at": _now()}

    def report(self) -> Path:
        S = self.state
        icon = {"done": "✅", "failed": "❌", "skipped": "⏭️", "blocked": "⛔", "waiting_for_agent": "⏳",
                "pending": "…", "running": "…"}
        L = [f"# Lauf {self.run_id} · Account {self.acc.id} ({self.acc['format']})", "",
             f"Status: **{S['status']}** · Start {S['started']} · Ende {S.get('ended', '')}", "", "## Ablauf", ""]
        for n in RUN_STEPS:
            s = S["steps"][n]
            L.append(f"- {icon.get(s['status'], '?')} {LABELS[n]} – {s['status']} {s.get('detail', '')}")
        for i, v in enumerate(S["videos"], 1):
            L += ["", f"### Video {i}: {v['idea'].get('title')} → **{v['status']}** {v.get('reason', '')}"]
            for n in VIDEO_STEPS:
                s = v["steps"].get(n, {"status": "fehlt"})
                res = s.get("result")
                L.append(f"- {icon.get(s['status'], '?')} {LABELS[n]} – {s['status']}"
                         + (f" · {s.get('detail')}" if s.get("detail") else "") + (f" · `{res}`"[:220] if res else ""))
            if v.get("video"):
                L.append(f"- Datei: `{v['video']}`")
        L += ["", "## Abschluss", ""]
        for n in END_STEPS:
            s = S["steps"][n]
            L.append(f"- {icon.get(s['status'], '?')} {LABELS[n]} – {s['status']} · {s.get('result', '')} {s.get('detail', '')}")
        ver = S.get("verification", {})
        L += ["", f"## Vollständigkeit: {'alle Schritte abgeschlossen' if ver.get('complete') else 'OFFEN: ' + ', '.join(ver.get('open', []))}"]
        msgs = self.bus.query(run_id=self.run_id, limit=1000)
        L += ["", f"## Agenten-Kommunikation ({len(msgs)} Nachrichten)", ""]
        L += [f"- {m.sender} → {m.recipient} [{m.kind}] {m.subject}" for m in msgs if m.kind in ("reject", "fix", "error", "insight")][:40]
        out = self.dir / "report.md"
        out.write_text("\n".join(L) + "\n", encoding="utf-8")
        return out


def run_accounts(accounts: List[str], count: Optional[int] = None, fast: bool = False,
                 approve_posting: bool = False) -> List[Dict]:
    """Mehrere Accounts nacheinander (skalierbar: jeder Account ist unabhängig, eigener Zustand/Speicher)."""
    from ..accounts import list_accounts
    accs = list_accounts() if accounts == ["all"] else [load_account(a) for a in accounts]
    base = load_config()
    out = []
    for a in accs:
        try:
            out.append(Master(a, base, fast=fast, approve_posting=approve_posting).run(count))
        except Exception as exc:
            log.error("Account %s: %s", a.id, exc)
            out.append({"account": a.id, "status": "error", "error": str(exc)})
    return out
