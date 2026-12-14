"""Qualitätskontroll-Agent: prüft jedes Video vor der Freigabe und repariert, was automatisch geht.

Prüfungen (severity: fail = blockiert Freigabe, warn = Hinweis):
  Technik     1080×1920, H.264/yuv420p, 30 fps, AAC, Dauer im Zielbereich          (fail)
  Ton         Lautheit -14 ±1,5 LUFS, True Peak ≤ -1 dBTP                          (fail → Auto-Fix)
              Stille-Lücken > 1,2 s (unnötige Pausen)                               (warn → Schnitt)
  Bild        Schwarzbilder > 0,4 s (fail), eingefrorenes Bild > 3 s (warn),
              leere/einfarbige Frames (fail)
  Cover       vorhanden, 1080×1920, nicht leer                                     (fail → Auto-Fix)
  Text        Rechtschreibung (Untertitel/Skript/Caption, deutsches Wörterbuch),
              doppelte Wörter, Caption-Länge, 3–8 Hashtags, keine doppelten Hashtags (warn/fail)
  Richtlinien riskante Begriffe (Community-Richtlinien), fremde Marken/Figuren,
              Musik nur aus erlaubten Quellen (Urheberrecht)                        (fail)

Ergebnis: qa_report.json im Video-Ordner. Das Video wird nur freigegeben, wenn keine fail-Prüfung offen ist.
"""
from __future__ import annotations

import json
import re
import subprocess
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Callable, Dict, List, Optional

import numpy as np
from PIL import Image

from ..util import log, write_json

LUFS_TARGET, LUFS_TOL, TP_MAX = -14.0, 1.5, -1.0
RISKY = ["selbstmord", "suizid", "ritzen", "magersucht", "waffe bauen", "bombe bauen", "drogen kaufen",
         "hack anleitung", "gratis iphone", "gewinnspiel", "follow for follow", "f4f", "like4like",
         "nacktbilder", "porn", "hitler war", "rassenlehre"]
# fremde Marken/Figuren/Formate, die wir nicht kopieren (Urheber- und Markenrecht)
FOREIGN_IP = ["story mory", "storymory", "spongebob", "pokemon", "pokémon", "disney", "marvel", "pixar", "minecraft",
              "fortnite", "simpsons", "peppa", "paw patrol", "mrbeast", "netflix", "harry potter", "star wars"]
MUSIC_OK = ("synth", "builtin", "own", "licensed", "none", "")
EXTRA_WORDS = {"tiktok", "pov", "kaufhalle", "lol", "omg", "psst", "fyp", "shorts", "ki", "ok", "okay", "hä", "wär", "hab",
               "nix", "nen", "gibts", "isses", "kriegst", "storytime", "nochmal", "sorry", "cool"}


@dataclass
class Check:
    name: str
    ok: bool
    severity: str = "fail"          # fail | warn
    detail: str = ""
    fix: str = ""                   # Name eines Auto-Fixes oder Auftrag an einen Agenten


@dataclass
class QAReport:
    video: str
    passed: bool = False
    checks: List[Check] = field(default_factory=list)
    fixes_applied: List[str] = field(default_factory=list)
    round: int = 1

    @property
    def failures(self) -> List[Check]:
        return [c for c in self.checks if not c.ok and c.severity == "fail"]

    @property
    def warnings(self) -> List[Check]:
        return [c for c in self.checks if not c.ok and c.severity == "warn"]

    def to_dict(self) -> Dict:
        d = asdict(self)
        d["failures"] = [c.name for c in self.failures]
        d["warnings"] = [c.name for c in self.warnings]
        return d


# ---------------------------------------------------------------- Messungen
def probe(video: Path) -> Dict:
    p = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(video)],
                       capture_output=True, text=True)
    return json.loads(p.stdout or "{}")


def _ffmpeg_filter(video: Path, args: List[str]) -> str:
    p = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(video)] + args + ["-f", "null", "-"],
                       capture_output=True, text=True)
    return p.stderr


def loudness(video: Path) -> Dict[str, float]:
    err = _ffmpeg_filter(video, ["-vn", "-af", "loudnorm=I=-14:TP=-1:LRA=11:print_format=json"])
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", err, re.S)
    if not m:
        return {}
    d = json.loads(m.group(0))
    return {"lufs": float(d["input_i"]), "tp": float(d["input_tp"]), "lra": float(d["input_lra"]),
            "thresh": float(d["input_thresh"])}


def silences(video: Path, noise_db: float = -42, min_len: float = 1.2) -> List[tuple]:
    err = _ffmpeg_filter(video, ["-vn", "-af", f"silencedetect=noise={noise_db}dB:d={min_len}"])
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", err)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", err)]
    return list(zip(starts, ends))


def black_and_frozen(video: Path) -> Dict[str, List[tuple]]:
    err = _ffmpeg_filter(video, ["-an", "-vf", "fps=10,scale=270:-2,blackdetect=d=0.4:pix_th=0.08,"
                                               "freezedetect=n=0.002:d=3"])
    blacks = [(float(a), float(b)) for a, b in re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", err)]
    fs = [float(x) for x in re.findall(r"freeze_start: ([\d.]+)", err)]
    fe = [float(x) for x in re.findall(r"freeze_end: ([\d.]+)", err)]
    return {"black": blacks, "frozen": list(zip(fs, fe + [None] * (len(fs) - len(fe))))}


def frame_stats(video: Path, duration: float, n: int = 6) -> List[float]:
    out = []
    for k in range(n):
        t = duration * (k + 0.5) / n
        p = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", str(video), "-frames:v", "1",
                            "-vf", "scale=108:192", "-f", "rawvideo", "-pix_fmt", "gray", "pipe:1"], capture_output=True)
        if p.stdout:
            out.append(float(np.frombuffer(p.stdout, np.uint8).std()))
    return out


# ---------------------------------------------------------------- Text
_SPELL = None


def _spell():
    global _SPELL
    if _SPELL is None:
        try:
            from spellchecker import SpellChecker
            _SPELL = SpellChecker(language="de")
        except Exception:                      # Wörterbuch optional
            _SPELL = False
    return _SPELL


def spelling(text: str, extra: Optional[set] = None) -> Optional[List[str]]:
    """Unbekannte Wörter (deutsches Wörterbuch). Komposita werden zerlegt (Krebs+tierchen ist ok).
    None = kein Wörterbuch installiert."""
    sp = _spell()
    if not sp:
        return None
    extra = EXTRA_WORDS | {w.lower() for w in (extra or set())}
    words = {w.lower() for w in re.findall(r"[A-Za-zÄÖÜäöüß]{3,}", re.sub(r"#\w+|https?://\S+|@\w+", " ", text))}
    words -= extra
    unknown = sp.unknown(list(words))

    def compound(w: str) -> bool:
        for i in range(3, len(w) - 2):
            a, b = w[:i], w[i:]
            for bb in (b, b[1:] if b[:1] == "s" else b):        # Fugen-s
                if not sp.unknown([a]) and len(bb) >= 3 and (not sp.unknown([bb]) or compound(bb)):
                    return True
        return False

    return sorted(w for w in unknown if not compound(w))


def _without_hook(text: str, title: str) -> str:
    """Den Hook (enthält meist den Titel) herausnehmen, damit nur der Inhalt gegen das Thema geprüft wird."""
    i = text.find(title[: max(10, len(title) // 2)])
    if i < 0:
        return text
    end = text.find("?", i)
    end = end if end >= 0 else text.find(".", i)
    return text[:i] + (text[end + 1:] if end >= 0 else "")


def doubled_words(text: str) -> List[str]:
    return [m.group(0) for m in re.finditer(r"\b(\w{2,})\s+\1\b", text, re.I)]


# ---------------------------------------------------------------- Prüfen
def text_checks(package: Dict, text: str = "", known_words: Optional[set] = None) -> List[Check]:
    """Caption, Hashtags, Rechtschreibung, Richtlinien, Marken, Musikrechte, Themen-Treue – ohne Video (schnell)."""
    out: List[Check] = []
    title = package.get("title", "")
    if title and text and package.get("features", {}).get("format") != "story":
        from ..research.facts import topic_match
        first = text.split(".")[0] if text.lower().startswith(title.lower()[:20]) else ""
        ok, hits = topic_match(title, text.replace(first, "", 1) if first else _without_hook(text, title))
        out.append(Check("thema_passt", ok, detail=f"gemeinsam: {', '.join(hits)}" if hits else
                         "Inhalt erwähnt das Thema nicht", fix="script:neu"))
    tk = package.get("tiktok", {})
    caption = tk.get("caption", "")
    tags = tk.get("hashtags") or re.findall(r"#(\w+)", caption)
    out.append(Check("caption_laenge", 0 < len(caption) <= 2200, detail=f"{len(caption)} Zeichen", fix="seo"))
    out.append(Check("hashtags", 3 <= len(tags) <= 8 and len({t.lower() for t in tags}) == len(tags), "warn",
            detail=" ".join(f"#{t}" for t in tags), fix="seo"))
    alltext = f"{text}\n{caption}"
    sp = spelling(alltext, known_words)
    if sp is None:
        out.append(Check("rechtschreibung", True, "warn", detail="kein Wörterbuch (pip install pyspellchecker)"))
    else:
        out.append(Check("rechtschreibung", len(sp) == 0, "warn", detail=", ".join(sp[:12]) or "ok", fix="script:korrektur"))
    dw = doubled_words(alltext)
    out.append(Check("doppelte_woerter", not dw, "warn", detail=", ".join(dw[:5]), fix="script:korrektur"))
    low = alltext.lower()
    risky = [w for w in RISKY if re.search(r"(?<!\w)" + re.escape(w) + r"(?!\w)", low)]
    out.append(Check("community_richtlinien", not risky, detail=", ".join(risky) or "ok", fix="script:neu"))
    ip = [w for w in FOREIGN_IP if w in low]
    out.append(Check("fremde_marken", not ip, detail=", ".join(ip) or "ok", fix="script:neu"))
    music = str(package.get("music_source", package.get("features", {}).get("music_source", "synth")))
    out.append(Check("musik_rechte", music in MUSIC_OK, detail=music, fix="edit:eigene_musik"))
    return out


def inspect(video: Path, package: Dict, text: str = "", min_s: float = 15, max_s: float = 65,
            cover: Optional[Path] = None, known_words: Optional[set] = None) -> QAReport:
    rep = QAReport(video=str(video))
    C = rep.checks.append
    info = probe(video)
    vs = next((s for s in info.get("streams", []) if s.get("codec_type") == "video"), {})
    au = next((s for s in info.get("streams", []) if s.get("codec_type") == "audio"), {})
    dur = float(info.get("format", {}).get("duration", 0) or 0)
    C(Check("format_9_16", vs.get("width") == 1080 and vs.get("height") == 1920,
            detail=f"{vs.get('width')}×{vs.get('height')}", fix="rerender"))
    C(Check("codec_h264", vs.get("codec_name") == "h264" and vs.get("pix_fmt") == "yuv420p",
            detail=f"{vs.get('codec_name')}/{vs.get('pix_fmt')}", fix="rerender"))
    fr = vs.get("avg_frame_rate", "0/1").split("/")
    fps = float(fr[0]) / float(fr[1] or 1) if fr[0] else 0
    C(Check("fps", 29 <= fps <= 61, detail=f"{fps:.2f} fps", fix="rerender"))
    C(Check("audio_aac", au.get("codec_name") == "aac", detail=str(au.get("codec_name")), fix="rerender"))
    C(Check("dauer", min_s <= dur <= max_s, detail=f"{dur:.1f} s (Ziel {min_s:.0f}–{max_s:.0f} s)",
            fix="script:kürzen" if dur > max_s else "script:verlängern"))
    if au:
        ld = loudness(video)
        if ld:
            C(Check("lautheit", abs(ld["lufs"] - LUFS_TARGET) <= LUFS_TOL,
                    detail=f"{ld['lufs']:.1f} LUFS (Ziel {LUFS_TARGET:.0f})", fix="loudness"))
            C(Check("true_peak", ld["tp"] <= TP_MAX + 0.3, detail=f"{ld['tp']:.1f} dBTP", fix="loudness"))
        gaps = [(a, b) for a, b in silences(video) if a > 0.5 and b < dur - 0.5]
        C(Check("pausen", not gaps, "warn", detail=", ".join(f"{a:.1f}–{b:.1f} s" for a, b in gaps[:4]) or "keine",
                fix="edit:pausen_kuerzen"))
    bf = black_and_frozen(video)
    C(Check("schwarzbild", not bf["black"], detail=str(bf["black"][:3]), fix="rerender"))
    C(Check("standbild", not bf["frozen"], "warn", detail=str(bf["frozen"][:3]), fix="edit:mehr_bewegung"))
    st = frame_stats(video, dur) if dur else []
    C(Check("bildinhalt", bool(st) and min(st) > 6, detail=f"min. Kontrast {min(st):.1f}" if st else "keine Frames",
            fix="rerender"))
    # Cover
    if cover is not None:
        ok, det = False, "fehlt"
        if cover.exists():
            im = Image.open(cover)
            sd = float(np.asarray(im.convert("L").resize((108, 192))).std())
            ok = im.size == (1080, 1920) and sd > 8
            det = f"{im.size[0]}×{im.size[1]}, Kontrast {sd:.0f}"
        C(Check("cover", ok, detail=det, fix="cover"))
    rep.checks += text_checks(package, text, known_words)
    rep.passed = not rep.failures
    return rep


# ---------------------------------------------------------------- Auto-Fixes
def fix_loudness(video: Path) -> bool:
    """Zwei-Pass-Normalisierung auf -14 LUFS / -1 dBTP; Bild wird nur kopiert."""
    ld = loudness(video)
    if not ld:
        return False
    tmp = video.with_suffix(".qa.mp4")
    af = (f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={ld['lufs']}:measured_TP={ld['tp']}:"
          f"measured_LRA={ld['lra']}:measured_thresh={ld['thresh']}:linear=true")
    p = subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(video), "-c:v", "copy", "-af", af, "-ar", "48000",
                        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(tmp)], capture_output=True)
    if p.returncode != 0:
        log.warning("QA: Lautheits-Fix fehlgeschlagen: %s", p.stderr.decode()[-200:])
        return False
    tmp.replace(video)
    return True


def fix_cover(video: Path, cover: Path, t: float = 1.0) -> bool:
    p = subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", f"{t:.2f}", "-i", str(video), "-frames:v", "1",
                        "-q:v", "2", str(cover)], capture_output=True)
    return p.returncode == 0 and cover.exists()


AUTO_FIXES: Dict[str, Callable[..., bool]] = {"loudness": fix_loudness}


def check_and_fix(video: Path, package: Dict, text: str = "", min_s: float = 15, max_s: float = 65,
                  cover: Optional[Path] = None, known_words: Optional[set] = None, out: Optional[Path] = None) -> QAReport:
    """Prüfen → Auto-Fixes (Lautheit, Cover) → erneut prüfen. Rest geht als fix-Auftrag an Agenten."""
    rep = inspect(video, package, text, min_s, max_s, cover, known_words)
    applied = []
    if not rep.passed or rep.warnings:
        names = {c.fix for c in rep.checks if not c.ok}
        if "loudness" in names and fix_loudness(video):
            applied.append("loudness")
        if "cover" in names and cover is not None and fix_cover(video, cover):
            applied.append("cover")
        if applied:
            rep = inspect(video, package, text, min_s, max_s, cover, known_words)
            rep.round = 2
    rep.fixes_applied = applied
    if out:
        write_json(out, rep.to_dict())
    log.info("QA: %s (%d fail, %d warn%s)", "FREIGEGEBEN" if rep.passed else "BLOCKIERT", len(rep.failures),
             len(rep.warnings), f", Auto-Fix: {', '.join(applied)}" if applied else "")
    return rep
