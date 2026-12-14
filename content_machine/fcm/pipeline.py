"""Produktionspipeline: Idee/Skript -> fertiges, vertontes, animiertes Video + Upload-Paket.

  1 Lernen      Playbook laden, Variante für dieses Video wählen (Ausnutzen/Experiment)
  2 Skript      script.json vom Agenten | Anthropic-API (opt-in) | Offline-Vorlage
  3 Viralität   Score + Verbesserungsvorschläge, ggf. Überarbeitung (LLM) oder Warnung
  4 Voiceover   TTS mit Wort-Zeitstempeln, Szenen-Timing
  5 Visuals     Hintergrund pro Szene
  6 Sound       Musik, SFX, Ducking, -14 LUFS
  7 Animation   Frames parallel rendern, H.264, Audio muxen
  8 Export      cover.jpg, captions.srt, upload_package.json (TikTok + Shorts), report.md
  9 Registrieren  Video + Merkmale in der Datenbank (für den Lernprozess)
"""
from __future__ import annotations

import datetime as dt
import shutil
import time
from pathlib import Path
from typing import List, Optional

from .agents import scriptwriter, seo, sound, virality, visuals, voice
from .analytics.store import Store
from .config import Cfg, resolve
from .learning.optimizer import apply_variant, duration_bucket, load_playbook, next_variant, pacing
from .models import Script, VideoFeatures
from .render.encode import render_video, snapshot
from .util import FcmError, log, probe_duration, read_json, require, slugify, write_json


def _srt_time(t: float) -> str:
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def make_srt(words: List[dict], max_words: int = 6) -> str:
    out, cur, n = [], [], 1
    for k, w in enumerate(words):
        cur.append(w)
        nxt = words[k + 1] if k + 1 < len(words) else None
        if len(cur) >= max_words or nxt is None or nxt["scene"] != w["scene"] or w["text"][-1:] in ".!?":
            out.append(f"{n}\n{_srt_time(cur[0]['start'])} --> {_srt_time(cur[-1]['end'])}\n"
                       f"{' '.join(x['text'] for x in cur)}\n")
            n += 1
            cur = []
    return "\n".join(out)


class Ctx(dict):
    """Arbeitsstand eines Videos – wird von Schritt zu Schritt (Agent zu Agent) weitergereicht."""
    __getattr__ = dict.get

    def __setattr__(self, k, v):
        self[k] = v


class Pipeline:
    """Die Produktion in einzelnen Schritten. `produce()` ruft alle nacheinander auf; der Master-Agent
    (fcm/orchestra/master.py) ruft sie einzeln über die Fach-Agenten auf, mit Prüfungen dazwischen."""

    def __init__(self, cfg: Cfg, store: Optional[Store] = None, account: str = "") -> None:
        self.cfg = cfg
        self.store = store or Store()
        self.account = account
        self.warnings: List[str] = []

    def warn(self, msg: str) -> None:
        self.warnings.append(msg)
        log.warning(msg)

    def produce(self, idea: str = "", script_path: Optional[Path] = None, facts: Optional[List[str]] = None,
                voice_pref: Optional[str] = None, learn: bool = True, seed: Optional[int] = None,
                keep_work: bool = False) -> Path:
        ctx = self.step_prepare(learn, seed)
        self.step_script(ctx, idea, script_path, facts)
        self.step_virality(ctx)
        self.step_voice(ctx, voice_pref)
        self.step_visuals(ctx)
        self.step_sound(ctx)
        self.step_render(ctx)
        self.step_export(ctx)
        self.step_register(ctx, keep_work)
        log.info("FERTIG in %.0fs: %s", time.time() - ctx.t0, ctx.video)
        return ctx.video

    # 1 Lernen
    def step_prepare(self, learn: bool = True, seed: Optional[int] = None) -> Ctx:
        require("ffmpeg")
        require("ffprobe")
        cfg = self.cfg
        ctx = Ctx(t0=time.time(), seed=seed if seed is not None else int(time.time()) % 100000,
                  run_id=dt.datetime.now().strftime("%Y%m%d_%H%M%S_%f")[:-3])
        ctx.work = resolve(f"data/runs/{ctx.run_id}")
        ctx.work.mkdir(parents=True, exist_ok=True)
        ctx.playbook = load_playbook(self.account or None) if learn else {}
        ctx.variant = next_variant(ctx.playbook, cfg, ctx.seed) if learn else {}
        if ctx.variant:
            apply_variant(cfg, ctx.variant)
            log.info("Lernen: Modus=%s, Theme=%s, Länge≈%ss, Hook-Empfehlung=%s", ctx.variant["mode"],
                     ctx.variant["theme"], ctx.variant["target_seconds"], ctx.variant["hook_style"])
            ctx.playbook.setdefault("recommendations", {}).setdefault("hook_style", ctx.variant["hook_style"])
        return ctx

    # 2 Skript
    def step_script(self, ctx: Ctx, idea: str = "", script_path: Optional[Path] = None,
                    facts: Optional[List[str]] = None, script: Optional[Script] = None) -> Script:
        if script is not None:
            pass
        elif script_path:
            script = scriptwriter.load_script(script_path)
            log.info("Skript: %s (vom Agenten/Datei)", Path(script_path).name)
        else:
            if not idea:
                raise FcmError("Bitte --idea oder --script angeben")
            script = scriptwriter.write_script(self.cfg, idea, facts, ctx.playbook)
        errs = scriptwriter.validate(script, self.cfg)
        if errs:
            raise FcmError("Skript ungültig:\n  " + "\n  ".join(errs))
        ctx.idea, ctx.facts, ctx.script = idea or script.topic, facts or [], script
        return script

    # 3 Viralität (einfache Schleife; der Master macht zusätzlich Varianten + Ablehnung)
    def step_virality(self, ctx: Ctx):
        cfg = self.cfg
        rep = virality.analyze(ctx.script, cfg)
        tries = 0
        while rep.score < float(cfg.script.min_virality_score) and scriptwriter.llm_available(cfg) and tries < 2:
            log.info("Viralität %.0f < %s -> Überarbeitung", rep.score, cfg.script.min_virality_score)
            ctx.script = scriptwriter.write_with_llm(cfg, ctx.idea, ctx.facts, ctx.playbook, virality.feedback_text(rep))
            rep = virality.analyze(ctx.script, cfg)
            tries += 1
        if rep.score < float(cfg.script.min_virality_score):
            self.warn(f"Viralitäts-Score {rep.score:.0f} unter Ziel {cfg.script.min_virality_score}: "
                      + virality.feedback_text(rep))
        log.info("Viralität: %.0f/100 %s", rep.score, rep.breakdown)
        write_json(ctx.work / "virality.json", rep)
        ctx.rep = rep
        return rep

    # 4 Voiceover
    def step_voice(self, ctx: Ctx, voice_pref: Optional[str] = None):
        vt = voice.synthesize(ctx.script, self.cfg, ctx.work, prefer=voice_pref)
        if vt.duration > float(self.cfg.script.max_seconds) + 2:
            self.warn(f"Video {vt.duration:.0f}s ist länger als {self.cfg.script.max_seconds}s – Skript kürzen")
        write_json(ctx.work / "script.json", ctx.script.to_dict())
        write_json(ctx.work / "words.json", vt.words)
        ctx.vt = vt
        return vt

    # 5 Visuals
    def step_visuals(self, ctx: Ctx):
        ctx.bgs = visuals.generate(ctx.script, self.cfg, ctx.work / "visuals", ctx.seed)
        return ctx.bgs

    # 6 Sound
    def step_sound(self, ctx: Ctx):
        ctx.mixinfo = sound.mix(ctx.script, ctx.vt, self.cfg, ctx.work, ctx.seed)
        return ctx.mixinfo

    # 7 Animation + Schnitt
    def step_render(self, ctx: Ctx) -> Path:
        cfg, script, vt = self.cfg, ctx.script, ctx.vt
        plan = {"w": int(cfg.render.width), "h": int(cfg.render.height), "fps": int(cfg.render.fps),
                "duration": vt.duration, "theme": cfg.visuals.theme, "render": dict(cfg.render),
                "captions": dict(cfg.captions),
                "scenes": [dict(s.__dict__, bg=b["path"]) for s, b in zip(script.scenes, ctx.bgs)],
                "words": [w.__dict__ for w in vt.words]}
        plan["captions"]["font_weight"] = cfg.captions.get("font_weight", "black")
        ctx.plan = plan
        ctx.plan_path = write_json(ctx.work / "plan.json", plan)
        slug = slugify(script.title or script.topic)
        if not ctx.out_dir:
            out_dir = resolve(cfg.export.output_dir) / f"{dt.date.today():%Y-%m-%d}_{slug}"
            if out_dir.exists():
                out_dir = out_dir.with_name(out_dir.name + f"_{ctx.run_id[-9:]}")
            out_dir.mkdir(parents=True, exist_ok=True)
            ctx.out_dir = out_dir
        ctx.slug = slug
        ctx.video = render_video(plan, ctx.plan_path, Path(ctx.mixinfo["path"]), ctx.out_dir / f"{slug}.mp4",
                                 crf=int(cfg.render.crf), preset=str(cfg.render.preset), workers=int(cfg.render.workers))
        return ctx.video

    # 8 Export (Cover, Untertitel, SEO, Upload-Paket)
    def step_export(self, ctx: Ctx, seo_meta: Optional[dict] = None) -> dict:
        cfg, script, rep, out_dir = self.cfg, ctx.script, ctx.rep, ctx.out_dir
        hook_end = script.scenes[0].end if script.scenes else 1.0
        snapshot(ctx.plan, min(hook_end * 0.7, 1.2), out_dir / "cover.jpg")
        (out_dir / "captions.srt").write_text(make_srt(ctx.plan["words"]), encoding="utf-8")
        seo_override = ctx.work / "seo.json"
        meta = seo_meta or (read_json(seo_override) if seo_override.exists() else
                            seo.build(script, cfg, ctx.playbook, ctx.vt.duration))
        dur = probe_duration(ctx.video)
        vid_id = f"{ctx.run_id[:15]}_{ctx.slug[:30]}"
        feats = VideoFeatures(hook_style=script.hook_style, category=script.category or "Sonstiges",
                              duration_bucket=duration_bucket(dur), pacing=pacing(len(script.scenes), dur),
                              music_mood=ctx.mixinfo["music_mood"], voice=ctx.vt.provider, theme=cfg.visuals.theme,
                              caption_style="karaoke", scene_count=len(script.scenes),
                              words_per_second=round(len(script.full_text.split()) / dur, 2),
                              virality_score=rep.score)
        package = {"fcm_id": vid_id, "account": self.account, "title": script.title or script.topic,
                   "video": ctx.video.name, "cover": "cover.jpg", "subtitles": "captions.srt",
                   "duration_seconds": round(dur, 2), "format": "1080x1920 H.264/AAC, 30 fps, -14 LUFS",
                   **meta, "features": feats.__dict__, "variant": ctx.variant, "virality": rep.__dict__,
                   "music_source": ctx.mixinfo.get("music_source", "synth"),
                   "ab_variants": ctx.ab_variants or [], "warnings": self.warnings, "published": False}
        write_json(out_dir / "upload_package.json", package)
        write_json(out_dir / "script.json", script.to_dict())
        self._report(out_dir, script, rep, package, time.time() - ctx.t0)
        ctx.package, ctx.features, ctx.duration = package, feats, dur
        return package

    # 9 Registrieren
    def step_register(self, ctx: Ctx, keep_work: bool = False) -> str:
        script, feats = ctx.script, ctx.features
        self.store.add_video(ctx.package["fcm_id"], created=dt.datetime.now().isoformat(timespec="seconds"),
                             title=script.title or script.topic, topic=script.topic, category=feats.category,
                             hook_style=script.hook_style, duration=ctx.duration, virality=ctx.rep.score,
                             features=feats.__dict__, path=str(ctx.video), run_dir=str(ctx.work),
                             account=self.account)
        if not keep_work:
            shutil.rmtree(ctx.work / "visuals", ignore_errors=True)
            shutil.rmtree(ctx.out_dir / "segments", ignore_errors=True)
        return ctx.package["fcm_id"]

    def _report(self, out_dir: Path, script: Script, rep, package: dict, secs: float) -> None:
        lines = [f"# {script.title or script.topic}", "",
                 f"- Dauer: {package['duration_seconds']} s · Produktionszeit: {secs:.0f} s",
                 f"- Viralitäts-Prognose: **{rep.score:.0f}/100** " + str(rep.breakdown),
                 f"- Stimme: {package['features']['voice']} · Theme: {package['features']['theme']} · "
                 f"Musik: {package['features']['music_mood']}", "", "## Skript", ""]
        lines += [f"{i + 1}. [{s.layout}] {s.text}" for i, s in enumerate(script.scenes)]
        if rep.issues or rep.suggestions:
            lines += ["", "## Verbesserungsvorschläge", ""] + [f"- {x}" for x in rep.issues + rep.suggestions]
        if package["warnings"]:
            lines += ["", "## Warnungen", ""] + [f"- {w}" for w in package["warnings"]]
        lines += ["", "## Upload (manuell)", "", "TikTok-Caption:", "", "```", package["tiktok"]["caption"], "```", "",
                  f"YouTube-Titel: {package['youtube_shorts']['title']}"]
        (out_dir / "report.md").write_text("\n".join(lines), encoding="utf-8")
