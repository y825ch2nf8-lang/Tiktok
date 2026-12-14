"""Posting-Agent: Zeitplan, Duplikat-Schutz und Veröffentlichung – nur mit Kontoberechtigung.

Modi (pro Account in config/accounts/<id>.yaml → posting.mode):
  manual      (Standard) Upload-Paket in output/<account>/to_post/<termin>_<slug>/ (Video, Cover,
              caption.txt, post.json) + Kalendereintrag (.ics). Du lädst selbst hoch.
  tiktok_api  Offizielle TikTok Content Posting API (Direct Post). Läuft NUR, wenn ALLES zutrifft:
                1. safety.allow_publish: true            (global, Standard false)
                2. Access-Token des Kontos in der Umgebungsvariable posting.token_env
                   (OAuth-Scope video.publish, eigene TikTok-Developer-App)
                3. Freigabe pro Durchlauf: `python -m fcm post --approve` bzw. `run --approve-posting`
              Sonst bleibt der Post im Status awaiting_approval. Nicht geprüfte Apps dürfen laut
              TikTok nur privat (SELF_ONLY) posten – die Privatsphäre wird gegen creator_info geprüft.

Duplikat-Schutz: SHA-256 des Videos + fcm_id im Posting-Register (Tabelle posts). Dasselbe Video
wird pro Account nie zweimal geplant/gepostet; über Accounts hinweg gibt es eine Warnung.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import math
import shutil
from pathlib import Path
from typing import Any, Dict, List, Optional

import requests

from ..analytics.store import Store
from ..config import Cfg, secret
from ..util import FcmError, log, write_json

API = "https://open.tiktokapis.com/v2"
CHUNK = 10 * 1024 * 1024
ACTIVE = ("scheduled", "ready_manual", "awaiting_approval", "processing", "published")


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with Path(path).open("rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


# ---------------------------------------------------------------- Zeitplan
def _tz(name: str):
    try:
        from zoneinfo import ZoneInfo
        return ZoneInfo(name)
    except Exception:
        return None


def slot_times(account: Dict, playbook: Dict) -> List[str]:
    """Posting-Uhrzeiten: gelernte beste Stunden (nur aus echten Daten) – sonst die konfigurierten Slots."""
    sch = account["schedule"]
    learned = playbook.get("best_post_hours") if playbook.get("learning_active") and sch.get("use_learned_hours") else []
    if learned:
        return [f"{int(h):02d}:{(17 + 7 * i) % 60:02d}" for i, h in enumerate(learned[: int(sch["max_per_day"])])]
    return list(sch["slots"])[: int(sch["max_per_day"])]


def next_slot(account: Dict, store: Store, playbook: Dict, now: Optional[dt.datetime] = None) -> dt.datetime:
    """Nächster freier Termin: max_per_day je Tag, keine zwei Posts im selben Slot."""
    tz = _tz(account["schedule"].get("timezone", "Europe/Berlin"))
    now = now or dt.datetime.now(tz)
    taken = {p["scheduled_at"] for p in store.posts(account["id"]) if p["status"] in ACTIVE}
    slots = sorted(slot_times(account, playbook))
    for day in range(0, 60):
        d = (now + dt.timedelta(days=day)).date()
        per_day = sum(1 for t in taken if t[:10] == d.isoformat())
        for s in slots:
            if per_day >= int(account["schedule"]["max_per_day"]):
                break
            hh, mm = (int(x) for x in s.split(":"))
            cand = dt.datetime(d.year, d.month, d.day, hh, mm, tzinfo=tz)
            if cand <= now + dt.timedelta(minutes=10):
                continue
            iso = cand.isoformat(timespec="minutes")
            if iso not in taken:
                return cand
    raise FcmError("kein freier Posting-Slot in den nächsten 60 Tagen")


# ---------------------------------------------------------------- Duplikate
def duplicate(store: Store, account: str, digest: str, video_id: str) -> Optional[Dict]:
    for p in store.posts():
        if p["status"] not in ACTIVE:
            continue
        if p["account"] == account and (p["sha256"] == digest or p["video_id"] == video_id):
            return p
    return None


def cross_account(store: Store, account: str, digest: str) -> List[str]:
    return sorted({p["account"] for p in store.posts() if p["sha256"] == digest and p["account"] != account
                   and p["status"] in ACTIVE})


# ---------------------------------------------------------------- TikTok Content Posting API
class TikTokPoster:
    """Minimaler Client für die offizielle Content Posting API (Direct Post, FILE_UPLOAD)."""

    def __init__(self, token: str, session: Optional[requests.Session] = None) -> None:
        self.http = session or requests.Session()
        self.h = {"Authorization": f"Bearer {token}", "Content-Type": "application/json; charset=UTF-8"}

    def _post(self, path: str, body: Dict) -> Dict:
        r = self.http.post(f"{API}{path}", headers=self.h, data=json.dumps(body), timeout=30)
        data = r.json() if r.content else {}
        err = data.get("error", {})
        if r.status_code >= 400 or (err.get("code") not in (None, "ok")):
            raise FcmError(f"TikTok API {path}: {r.status_code} {err.get('code')} {err.get('message', '')}")
        return data.get("data", {})

    def creator_info(self) -> Dict:
        return self._post("/post/publish/creator_info/query/", {})

    def publish(self, video: Path, caption: str, privacy: str, allow_comments: bool = True,
                cover_ms: int = 1000) -> str:
        info = self.creator_info()
        options = info.get("privacy_level_options") or []
        if privacy not in options:
            raise FcmError(f"Privatsphäre {privacy} für dieses Konto nicht erlaubt (erlaubt: {options})")
        size = video.stat().st_size
        chunk = size if size < 5 * 1024 * 1024 else CHUNK
        count = max(1, math.floor(size / chunk))
        init = self._post("/post/publish/video/init/", {
            "post_info": {"title": caption[:2200], "privacy_level": privacy,
                          "disable_comment": not allow_comments or bool(info.get("comment_disabled")),
                          "disable_duet": bool(info.get("duet_disabled")),
                          "disable_stitch": bool(info.get("stitch_disabled")),
                          "video_cover_timestamp_ms": cover_ms},
            "source_info": {"source": "FILE_UPLOAD", "video_size": size, "chunk_size": chunk,
                            "total_chunk_count": count}})
        url, pid = init["upload_url"], init["publish_id"]
        with video.open("rb") as f:
            for i in range(count):
                start = i * chunk
                end = size - 1 if i == count - 1 else start + chunk - 1
                f.seek(start)
                body = f.read(end - start + 1)
                r = self.http.put(url, data=body, timeout=120, headers={
                    "Content-Type": "video/mp4", "Content-Length": str(len(body)),
                    "Content-Range": f"bytes {start}-{end}/{size}"})
                if r.status_code not in (200, 201, 206):
                    raise FcmError(f"Upload-Teil {i + 1}/{count} fehlgeschlagen: HTTP {r.status_code}")
        return pid

    def status(self, publish_id: str) -> Dict:
        return self._post("/post/publish/status/fetch/", {"publish_id": publish_id})


# ---------------------------------------------------------------- Agent
class PostingAgent:
    def __init__(self, cfg: Cfg, account: Dict, store: Optional[Store] = None,
                 session: Optional[requests.Session] = None) -> None:
        self.cfg, self.acc, self.store, self.session = cfg, account, store or Store(), session

    def can_publish(self) -> Dict[str, Any]:
        p = self.acc["posting"]
        reasons = []
        if p["mode"] != "tiktok_api":
            reasons.append("posting.mode ist manual")
        if not self.cfg.safety.allow_publish:
            reasons.append("safety.allow_publish ist false")
        if not p.get("token_env") or not secret(p["token_env"]):
            reasons.append(f"kein Token in {p.get('token_env') or 'posting.token_env'}")
        return {"ok": not reasons, "reasons": reasons}

    def schedule(self, video: Path, package: Dict, cover: Optional[Path], playbook: Dict,
                 now: Optional[dt.datetime] = None) -> Dict:
        """Plant einen Post (Status ready_manual oder awaiting_approval). Gibt den Registereintrag zurück."""
        digest = sha256(video)
        vid = package.get("fcm_id", video.stem)
        dup = duplicate(self.store, self.acc["id"], digest, vid)
        if dup:
            log.warning("Posting: Duplikat verhindert – %s ist schon %s (%s)", vid, dup["status"], dup["scheduled_at"])
            return {**dup, "duplicate": True}
        others = cross_account(self.store, self.acc["id"], digest)
        when = next_slot(self.acc, self.store, playbook, now)
        caption = package.get("tiktok", {}).get("caption", "")
        bundle = self.acc_output() / "to_post" / f"{when:%Y-%m-%d_%H%M}_{vid[:40]}"
        bundle.mkdir(parents=True, exist_ok=True)
        shutil.copy2(video, bundle / video.name)
        if cover and cover.exists():
            shutil.copy2(cover, bundle / "cover.jpg")
        (bundle / "caption.txt").write_text(caption, encoding="utf-8")
        mode = self.acc["posting"]["mode"]
        status = "ready_manual" if mode == "manual" else "awaiting_approval"
        post = {"account": self.acc["id"], "video_id": vid, "sha256": digest,
                "caption_hash": hashlib.sha1(caption.encode()).hexdigest(), "mode": mode, "status": status,
                "scheduled_at": when.isoformat(timespec="minutes"), "posted_at": "", "platform_post_id": "",
                "bundle": str(bundle), "detail": json.dumps({"cross_account": others}),
                "created": dt.datetime.now().isoformat(timespec="seconds")}
        post["id"] = self.store.add_post(**post)
        write_json(bundle / "post.json", {**post, "video": video.name, "hashtags": package.get("tiktok", {}).get("hashtags", []),
                                          "privacy": self.acc["posting"]["privacy"],
                                          "hinweis": "Manuell hochladen" if mode == "manual" else
                                          "Wird nach Freigabe (--approve) über die TikTok-API gepostet"})
        self._ics(bundle / "termin.ics", when, f"TikTok posten: {package.get('title') or vid}", bundle)
        if others:
            log.warning("Posting: gleiches Video ist auch bei %s eingeplant", ", ".join(others))
        log.info("Posting: %s → %s (%s)", vid, post["scheduled_at"], status)
        return post

    def acc_output(self) -> Path:
        from ..config import resolve
        return resolve("output") / self.acc["id"]

    @staticmethod
    def _ics(path: Path, when: dt.datetime, title: str, bundle: Path) -> None:
        u = when.astimezone(dt.timezone.utc)
        path.write_text("\r\n".join([
            "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//fcm//posting//DE", "BEGIN:VEVENT",
            f"UID:{bundle.name}@fcm", f"DTSTAMP:{dt.datetime.now(dt.timezone.utc):%Y%m%dT%H%M%SZ}",
            f"DTSTART:{u:%Y%m%dT%H%M%SZ}", f"DTEND:{u + dt.timedelta(minutes=15):%Y%m%dT%H%M%SZ}",
            f"SUMMARY:{title[:70]}", f"DESCRIPTION:Ordner: {bundle}", "END:VEVENT", "END:VCALENDAR", ""]),
            encoding="utf-8")

    def publish_due(self, approve: bool = False, now: Optional[dt.datetime] = None) -> List[Dict]:
        """Fällige Posts im Modus tiktok_api veröffentlichen – nur mit Freigabe und Berechtigung."""
        now = now or dt.datetime.now(dt.timezone.utc)
        done = []
        for p in self.store.posts(self.acc["id"], "awaiting_approval"):
            if dt.datetime.fromisoformat(p["scheduled_at"]) > now:
                continue
            gate = self.can_publish()
            if not approve or not gate["ok"]:
                why = gate["reasons"] + ([] if approve else ["keine Freigabe (--approve)"])
                log.info("Posting: %s nicht veröffentlicht – %s", p["video_id"], "; ".join(why))
                done.append({**p, "blocked": why})
                continue
            bundle = Path(p["bundle"])
            video = next(bundle.glob("*.mp4"))
            if sha256(video) != p["sha256"]:
                self.store.update_post(p["id"], status="failed", detail="Video wurde nach der Planung verändert")
                continue
            caption = (bundle / "caption.txt").read_text(encoding="utf-8")
            try:
                poster = TikTokPoster(secret(self.acc["posting"]["token_env"]), self.session)
                pid = poster.publish(video, caption, self.acc["posting"]["privacy"],
                                     bool(self.acc["posting"].get("allow_comments", True)))
                self.store.update_post(p["id"], status="processing", platform_post_id=pid,
                                       posted_at=dt.datetime.now().isoformat(timespec="seconds"))
                done.append({**p, "status": "processing", "platform_post_id": pid})
            except Exception as exc:
                self.store.update_post(p["id"], status="failed", detail=str(exc)[:300])
                done.append({**p, "status": "failed", "error": str(exc)})
        return done

    def refresh(self) -> List[Dict]:
        """Status laufender API-Posts abfragen (PUBLISH_COMPLETE → published, Fehler → failed)."""
        out = []
        tok = secret(self.acc["posting"].get("token_env", "") or "")
        if not tok:
            return out
        poster = TikTokPoster(tok, self.session)
        for p in self.store.posts(self.acc["id"], "processing"):
            try:
                st = poster.status(p["platform_post_id"])
            except Exception as exc:
                log.warning("Posting-Status %s: %s", p["video_id"], exc)
                continue
            s = st.get("status", "")
            if s == "PUBLISH_COMPLETE":
                ids = st.get("publicaly_available_post_id") or st.get("publicly_available_post_id") or []
                self.store.update_post(p["id"], status="published",
                                       platform_post_id=str(ids[0]) if ids else p["platform_post_id"])
            elif s == "FAILED":
                self.store.update_post(p["id"], status="failed", detail=st.get("fail_reason", ""))
            out.append({"video_id": p["video_id"], "status": s})
        return out
