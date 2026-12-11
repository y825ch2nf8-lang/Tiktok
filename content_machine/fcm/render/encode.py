"""Videoschnitt-Agent (Werkzeugseite): Frames parallel rendern, als H.264 kodieren, Audio muxen.

Jeder Worker-Prozess rendert einen Frame-Bereich in ein eigenes Segment (gleiche Codec-Parameter),
danach werden die Segmente verlustfrei aneinandergehängt und mit dem Audio-Mix zusammengeführt.
"""
from __future__ import annotations

import json
import os
import subprocess
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from typing import List, Tuple

from ..util import FcmError, log, run


def _render_segment(args: Tuple[str, int, int, str, int, str]) -> str:
    plan_path, f0, f1, out, crf, preset = args
    plan = json.loads(Path(plan_path).read_text(encoding="utf-8"))
    if plan.get("renderer") == "story":
        from ..story.render import StoryRenderer as Renderer
    else:
        from .frames import Renderer
    r = Renderer(plan)
    W, H, fps = plan["w"], plan["h"], plan["fps"]
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(fps),
           "-i", "pipe:0", "-c:v", "libx264", "-preset", preset, "-crf", str(crf), "-pix_fmt", "yuv420p",
           "-profile:v", "high", "-level", "4.2", "-g", str(fps * 2), "-threads", "2", out]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        for n in range(f0, f1):
            proc.stdin.write(r.frame(n / fps).tobytes())
        proc.stdin.close()
    except BrokenPipeError:
        pass
    err = proc.stderr.read().decode()
    if proc.wait() != 0:
        raise RuntimeError(f"ffmpeg-Segment {out}: {err[-500:]}")
    return out


def render_video(plan: dict, plan_path: Path, audio: Path, out: Path, crf: int = 19, preset: str = "medium",
                 workers: int = 0) -> Path:
    fps = plan["fps"]
    total = int(round(plan["duration"] * fps))
    workers = workers or max(1, min(8, (os.cpu_count() or 2)))
    seg_dir = out.parent / "segments"
    seg_dir.mkdir(parents=True, exist_ok=True)
    bounds = [round(total * k / workers) for k in range(workers + 1)]
    jobs = [(str(plan_path), bounds[k], bounds[k + 1], str(seg_dir / f"seg_{k:02d}.mp4"), crf, preset)
            for k in range(workers) if bounds[k + 1] > bounds[k]]
    log.info("Rendering: %d Frames (%.1fs @ %dfps) auf %d Prozessen", total, plan["duration"], fps, len(jobs))
    if len(jobs) == 1:
        segs = [_render_segment(jobs[0])]
    else:
        with ProcessPoolExecutor(max_workers=len(jobs)) as ex:
            segs = list(ex.map(_render_segment, jobs))
    concat = seg_dir / "list.txt"
    concat.write_text("".join(f"file '{Path(s).name}'\n" for s in segs), encoding="utf-8")
    run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", concat, "-i", audio,
         "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
         "-shortest", "-movflags", "+faststart", out])
    return out


def snapshot(plan: dict, t: float, out: Path) -> Path:
    """Einzelnen Frame als JPG (Cover/Vorschau)."""
    from .frames import Renderer
    Renderer(plan).frame(t).save(out, quality=92)
    return out
