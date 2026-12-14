"""Die Fach-Agenten. Jeder hat eine Rolle, bekommt einen Auftrag (task), liefert ein strukturiertes
Ergebnis (result) und meldet Probleme (reject / fix / error) über den Bus an den Master.

    TrendAgent        1  Trends + Ideen recherchieren
    ViralityAgent     2  Ideen und Skripte 1–100 bewerten, Schwaches ablehnen
    ScriptAgent       4  Skript schreiben/überarbeiten, Hook-Varianten für A/B
    VoiceAgent        5  Voiceover mit Wort-Zeitstempeln
    VisualAgent       6  Bildmaterial (Hintergründe/Icons/KI-Bilder), Cover
    EditorAgent       7+8  Schnitt, Zooms, Übergänge, SFX, Musik, Untertitel, 9:16-Export
    QAAgent           9  Qualitätskontrolle + Auto-Fixes, Freigabe
    SEOAgent          10 Caption, Hashtags, Keywords, Titel
    PostingAgent      11 Termin, Duplikat-Schutz, Veröffentlichung (nur mit Berechtigung)
    PerformanceAgent  12 echte Kennzahlen importieren
    OptimizerAgent    13 aus Daten lernen → Playbook + Strategie an alle
"""
from __future__ import annotations

import datetime as dt
import shutil
from pathlib import Path
from typing import TYPE_CHECKING, Any, Dict, List, Optional

from ..agents import posting as posting_mod
from ..agents import qa, scriptwriter, seo, virality
from ..models import Script
from ..util import FcmError, log, read_json, write_json
from .bus import Message

if TYPE_CHECKING:
    from .master import Master


class NeedsAgent(FcmError):
    """Schritt braucht einen Claude-Code-Agenten (z. B. story-writer) – Master legt einen Auftrag auf den Bus."""

    def __init__(self, agent: str, task: str, payload: Optional[Dict] = None) -> None:
        super().__init__(task)
        self.agent, self.task, self.payload = agent, task, payload or {}


class Rejected(FcmError):
    def __init__(self, reason: str, report: Optional[Dict] = None) -> None:
        super().__init__(reason)
        self.report = report or {}


class Agent:
    name = "agent"
    role = ""

    def __init__(self, master: "Master") -> None:
        self.m = master

    @property
    def cfg(self):
        return self.m.cfg

    def tell(self, to: str, kind: str, subject: str, payload: Optional[Dict] = None) -> Message:
        return self.m.bus.send(Message(self.name, to, kind, subject, payload or {}, self.m.run_id, self.m.acc.id))


# ---------------------------------------------------------------- 1 Trends
class TrendAgent(Agent):
    name, role = "trend-researcher", "Trends, Sounds, Hashtags, Formate und Nischen finden"

    def run(self) -> Dict:
        from ..research.trends import run_research
        out = run_research(self.cfg, None, self.m.playbook, out_dir=self.m.acc.dir("trends"))
        data = read_json(out)
        ideas = [i for i in data["ideas"] if not i["sensitive"]]
        if not ideas:
            raise FcmError("keine Ideen gefunden (alle Quellen leer)")
        summary = {"file": str(out), "idea_count": len(ideas), "sources_ok": data.get("sources_ok", []),
                   "skipped_sources": list(data.get("errors", {})), "top": [i["title"] for i in ideas[:5]],
                   "tiktok": {k: data["tiktok"][k][:5] for k in ("hashtags", "formats", "viral")} if data.get("tiktok") else None}
        self.tell("virality-analyst", "result", "Ideen zur Bewertung", summary)
        return {"ideas": ideas, **summary}


# ---------------------------------------------------------------- 2 Viralität
class ViralityAgent(Agent):
    name, role = "virality-analyst", "Viralitäts-Score 1–100, schwache Ideen/Skripte ablehnen"

    def rate_ideas(self, ideas: List[Dict]) -> List[Dict]:
        titles = [v["title"] or "" for v in self.m.store.videos(self.m.acc.id)]
        rated = sorted((virality.score_idea(i, self.m.playbook, titles, self.cfg) for i in ideas),
                       key=lambda x: -x["score"])
        thr = float(self.m.acc["production"]["min_idea_score"])
        rejected = [r for r in rated if r["score"] < thr]
        if rejected:
            self.tell("trend-researcher", "reject", f"{len(rejected)} Ideen unter {thr:.0f}",
                      {"examples": [{"title": r["title"], "score": r["score"], "reasons": r["reasons"]} for r in rejected[:5]]})
        return rated

    def rate_script(self, script: Script) -> Dict:
        rep = virality.analyze(script, self.cfg)
        return {"score": rep.score, "breakdown": rep.breakdown, "issues": rep.issues, "suggestions": rep.suggestions,
                "report": rep}

    def rate_story(self, story: Dict) -> Dict:
        from ..story.check import analyze_story
        return analyze_story(story)


# ---------------------------------------------------------------- 4 Skript
class ScriptAgent(Agent):
    name, role = "script-writer", "Skripte mit starkem Hook, Spannung, Payoff, CTA + A/B-Varianten"

    def from_queue(self) -> Optional[Path]:
        files = sorted(self.m.acc.dir("queue").glob("*.json"))
        return files[0] if files else None

    def consume(self, path: Path) -> None:
        done = self.m.acc.dir("queue", "done")
        done.mkdir(parents=True, exist_ok=True)
        shutil.move(str(path), done / path.name)

    def write(self, idea: Dict) -> Dict:
        """Skript-Quelle in dieser Reihenfolge: Warteschlange (Claude-Agent) → LLM-API (wenn erlaubt) →
        Offline-Vorlage aus Fakten → sonst Auftrag an den Claude-Agenten script-writer."""
        q = self.from_queue()
        if q:
            return {"script": scriptwriter.load_script(q), "source": f"queue:{q.name}", "queue_file": q}
        title = idea.get("angle") or idea["title"]
        if scriptwriter.llm_available(self.cfg):
            return {"script": scriptwriter.write_with_llm(self.cfg, title, [], self.m.playbook), "source": "llm"}
        from ..research.facts import find_facts
        facts, src = find_facts(idea["title"], self.m.acc.id)
        if not facts:
            raise NeedsAgent("script-writer", f"Skript zu „{title}“ schreiben und als JSON in "
                             f"{self.m.acc.dir('queue')} ablegen (Format docs/SCRIPT_FORMAT.md)",
                             {"idea": idea, "queue_dir": str(self.m.acc.dir("queue"))})
        s = scriptwriter.write_offline(self.cfg, idea["title"], facts, self.m.playbook)
        s.sources = [src]
        return {"script": s, "source": f"offline:{src}"}

    def improve(self, script: Script, report: Dict, idea: str) -> Script:
        if scriptwriter.llm_available(self.cfg):
            return scriptwriter.write_with_llm(self.cfg, idea, [], self.m.playbook,
                                               "; ".join(report["issues"] + report["suggestions"]))
        return scriptwriter.revise_offline(script, report["issues"])

    def variants(self, script: Script, rater: ViralityAgent) -> List[Dict]:
        n = int(self.m.acc["production"]["ab_variants"])
        out = []
        for v in scriptwriter.hook_variants(script, n):
            s = scriptwriter.with_hook(script, v["hook"], v["style"])
            out.append({**v, "score": rater.rate_script(s)["score"]})
        return sorted(out, key=lambda x: -x["score"])


# ---------------------------------------------------------------- 5–8 Produktion
class VoiceAgent(Agent):
    name, role = "voiceover-producer", "natürliche Stimme, Tempo/Emotion, Wort-Synchronität"

    def run(self, pipe, ctx) -> Dict:
        vt = pipe.step_voice(ctx)
        if not vt.words:
            raise FcmError("Voiceover ohne Wort-Zeitstempel")
        return {"provider": vt.provider, "duration": round(vt.duration, 2), "words": len(vt.words)}


class VisualAgent(Agent):
    name, role = "image-generator", "Bildmaterial, Cover, einheitliche visuelle Identität"

    def run(self, pipe, ctx) -> Dict:
        bgs = pipe.step_visuals(ctx)
        missing = [b for b in bgs if not Path(b["path"]).exists()]
        if missing:
            raise FcmError(f"{len(missing)} Hintergründe fehlen")
        return {"images": len(bgs), "providers": sorted({b.get("provider", "?") for b in bgs}),
                "theme": self.cfg.visuals.theme}


class EditorAgent(Agent):
    name, role = "video-editor", "Schnitt, Pausen, Zooms, Übergänge, SFX, Musik, Untertitel, 9:16"

    def run(self, pipe, ctx) -> Dict:
        mix = pipe.step_sound(ctx)
        video = pipe.step_render(ctx)
        return {"video": str(video), "music": mix["music_mood"], "music_source": mix.get("music_source"),
                "sfx": mix.get("sfx_provider")}

    def tighten(self) -> None:
        """Korrektur nach QA 'pausen': Satzpausen und Nachlauf verkürzen (wirkt beim nächsten Rendern)."""
        v = self.cfg["voice"]
        v["sentence_pause"] = max(0.04, float(v.get("sentence_pause", 0.12)) * 0.5)
        v["pad_end"] = max(0.3, float(v.get("pad_end", 0.6)) * 0.6)


class SEOAgent(Agent):
    name, role = "seo-optimizer", "virale Caption, Hashtags, Keywords, Titel"

    def explainer(self, pipe, ctx) -> Dict:
        return pipe.step_export(ctx)

    def story(self, story: Dict, out_dir: Path, info: Dict) -> Dict:
        title = story.get("title", "")
        part = story.get("part")
        poll = story.get("poll") or {}
        tags = [t.lstrip("#") for t in story.get("hashtags", ["pov", "storytime", "fyp"])][:6]
        q = poll.get("question", "Was würdest du tun?").capitalize()
        caption = (f"{title}{f' (Teil {part})' if part else ''} 😳\n{q} "
                   f"A: {poll.get('a', '')} oder B: {poll.get('b', '')}? Schreib's in die Kommentare 👇"
                   f"\n\n" + " ".join(f"#{t}" for t in tags))
        pkg = {"fcm_id": f"{self.m.run_id[:15]}_{out_dir.name[-30:]}", "account": self.m.acc.id, "title": title,
               "video": Path(info["video"]).name, "cover": "cover.jpg", "duration_seconds": info["duration"],
               "tiktok": {"caption": caption, "hashtags": tags, "cover_text": title[:40]},
               "features": {"format": "story", "hook_style": "story", "category": "Story", "voice": ",".join(info["voices"]),
                            "duration_bucket": "", "music_source": "synth"},
               "music_source": "synth", "published": False}
        (out_dir / "caption.txt").write_text(caption + "\n", encoding="utf-8")
        write_json(out_dir / "upload_package.json", pkg)
        return pkg


# ---------------------------------------------------------------- 9 QA
class QAAgent(Agent):
    name, role = "qa-controller", "Bild, Ton, Untertitel, Schnitt, Rechtschreibung, Richtlinien prüfen + freigeben"

    def run(self, video: Path, package: Dict, text: str, cover: Path, known: Optional[set] = None) -> qa.QAReport:
        c = self.cfg.script
        rep = qa.check_and_fix(video, package, text, float(c.min_seconds) - 7, float(c.max_seconds) + 10, cover,
                               known, out=video.parent / "qa_report.json")
        for chk in rep.failures + rep.warnings:
            target = (chk.fix.split(":")[0] if chk.fix else "master")
            to = {"script": "script-writer", "edit": "video-editor", "seo": "seo-optimizer", "rerender": "video-editor",
                  "cover": "image-generator", "loudness": "video-editor"}.get(target, "master-agent")
            self.tell(to, "fix", f"QA {chk.severity}: {chk.name}", {"detail": chk.detail, "fix": chk.fix,
                                                                     "video": str(video)})
        return rep

    def gate_text(self, package: Dict, text: str, known: Optional[set] = None) -> List[qa.Check]:
        return [c for c in qa.text_checks(package, text, known) if not c.ok and c.severity == "fail"]


# ---------------------------------------------------------------- 11 Posting
class PostingAgent(Agent):
    name, role = "posting-agent", "Zeitplan, Duplikat-Schutz, Veröffentlichung nur mit Berechtigung"

    def run(self, video: Path, package: Dict, cover: Path, approve: bool = False) -> Dict:
        pa = posting_mod.PostingAgent(self.cfg, self.m.acc, self.m.store)
        post = pa.schedule(video, package, cover, self.m.playbook)
        published = pa.publish_due(approve=approve) if self.m.acc["posting"]["mode"] == "tiktok_api" else []
        return {"status": post["status"], "scheduled_at": post["scheduled_at"], "bundle": post.get("bundle"),
                "duplicate": bool(post.get("duplicate")), "can_publish": pa.can_publish(), "published_now": published}


# ---------------------------------------------------------------- 12 Performance
class PerformanceAgent(Agent):
    name, role = "performance-analyst", "echte Kennzahlen importieren (CSV-Export / TikTok Display API)"

    def run(self) -> Dict:
        from ..analytics.importers import import_csv
        from ..config import secret
        imp = self.m.acc.dir("metrics_import")
        done = imp / "done"
        done.mkdir(parents=True, exist_ok=True)
        res = {"files": 0, "imported": 0, "unmatched": 0, "api": 0}
        for f in sorted(imp.glob("*.csv")):
            r = import_csv(self.m.store, f, "tiktok")
            res["files"] += 1
            res["imported"] += r["imported"]
            res["unmatched"] += r["unmatched"]
            shutil.move(str(f), done / f"{dt.datetime.now():%Y%m%d_%H%M%S}_{f.name}")
        tok = secret(self.m.acc["posting"].get("token_env") or "")
        if tok:
            pa = posting_mod.PostingAgent(self.cfg, self.m.acc, self.m.store)
            pa.refresh()
            posts = {p["platform_post_id"]: p for p in self.m.store.posts(self.m.acc.id, "published") if p["platform_post_id"]}
            if posts:
                from ..research.tiktok import own_video_metrics
                now = dt.datetime.now().isoformat(timespec="seconds")
                for v in own_video_metrics(tok, list(posts)):
                    p = posts.get(str(v.get("id")))
                    if p:
                        self.m.store.add_metrics(p["video_id"], "tiktok", now, source="tiktok_api",
                                                 posted_at=p["posted_at"], views=v.get("view_count"),
                                                 likes=v.get("like_count"), comments=v.get("comment_count"),
                                                 shares=v.get("share_count"))
                        res["api"] += 1
        res["videos_with_data"] = len({m["video_id"] for m in self.m.store.latest_metrics(self.m.acc.id)})
        return res


# ---------------------------------------------------------------- 13 Optimierung
class OptimizerAgent(Agent):
    name, role = "optimization-agent", "aus echten Daten lernen, Strategie an alle Agenten"

    def run(self) -> Dict:
        from ..learning.optimizer import learn
        pb = learn(self.m.store, self.cfg, account=self.m.acc.id)
        strategy = {
            "updated": pb["updated"], "account": self.m.acc.id, "based_on_videos": pb["videos_with_data"],
            "learning_active": pb["learning_active"],
            "script": {"hook_style": pb["recommendations"].get("hook_style"),
                       "length": pb["recommendations"].get("duration_bucket")},
            "editing": {"pacing": pb["recommendations"].get("pacing"), "music": pb["recommendations"].get("music_mood"),
                        "theme": pb["recommendations"].get("theme")},
            "topics": {"category_weights": pb["category_weights"]},
            "posting": {"best_hours": pb["best_post_hours"] if pb["learning_active"] else []},
            "next_experiment": pb["next_experiment"], "insights": pb["insights"],
            "virality_model": {"correlation_with_real_results": pb["virality_correlation"]},
        }
        write_json(self.m.acc.dir("strategy.json"), strategy)
        for to, part in (("script-writer", "script"), ("video-editor", "editing"), ("trend-researcher", "topics"),
                         ("posting-agent", "posting")):
            self.tell(to, "insight", f"Strategie-Update ({pb['videos_with_data']} Videos mit echten Daten)",
                      {part: strategy[part], "insights": pb["insights"][:5]})
        return {"videos_with_data": pb["videos_with_data"], "learning_active": pb["learning_active"],
                "recommendations": pb["recommendations"], "insights": pb["insights"]}
