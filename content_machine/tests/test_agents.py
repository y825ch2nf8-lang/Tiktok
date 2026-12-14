"""Tests für jeden Agenten des Multi-Agenten-Systems + den Master (ohne Netzwerk, isolierte Daten).

Ausführen: python -m pytest -q tests/test_agents.py
"""
from __future__ import annotations

import copy
import datetime as dt
import json
import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from fcm import accounts as accounts_mod  # noqa: E402
from fcm.agents import posting, qa, scriptwriter, virality  # noqa: E402
from fcm.analytics.store import Store  # noqa: E402
from fcm.config import load_config  # noqa: E402
from fcm.learning import optimizer  # noqa: E402
from fcm.models import Script  # noqa: E402
from fcm.orchestra import master as master_mod  # noqa: E402
from fcm.orchestra.agents import NeedsAgent  # noqa: E402
from fcm.orchestra.bus import Bus, Message  # noqa: E402
from fcm.research import facts, tiktok  # noqa: E402
from fcm.story.check import analyze_story  # noqa: E402
from fcm.story.sheet import check_cast, render_sheet  # noqa: E402
from fcm.util import FcmError  # noqa: E402

KRAKEN = ROOT / "examples" / "kraken_script.json"
STORY = ROOT / "examples" / "story_kasse.json"


@pytest.fixture()
def cfg():
    return load_config()


@pytest.fixture()
def store(tmp_path):
    return Store(tmp_path / "t.sqlite")


@pytest.fixture()
def sandbox(tmp_path, monkeypatch):
    """Account-Daten, Läufe und Playbooks landen im tmp-Ordner statt in data/."""
    real = accounts_mod.resolve

    def fake(rel):
        rel = str(rel)
        if rel.startswith(("data/", "output")):
            return tmp_path / rel
        return real(rel)
    monkeypatch.setattr(accounts_mod, "resolve", fake)
    monkeypatch.setattr(optimizer, "resolve", fake)
    monkeypatch.setattr(master_mod, "run_dir", lambda acc, rid: tmp_path / "runs" / acc / rid)
    return tmp_path


def make_account(sandbox, **over):
    data = {"id": "testacc", "format": "explainer", "production": {"max_qa_rounds": 1}}
    for k, v in over.items():
        if isinstance(v, dict):
            data.setdefault(k, {}).update(v)
        else:
            data[k] = v
    p = sandbox / f"{data['id']}.yaml"
    import yaml
    p.write_text(yaml.safe_dump(data), encoding="utf-8")
    return accounts_mod.load_account(str(p))


# ================================================================== Nachrichten-Bus
def test_bus_send_inbox_ack(store, tmp_path):
    bus = Bus(store, tmp_path / "run")
    m = bus.send(Message("virality-analyst", "script-writer", "reject", "Score 58 < 70", {"issues": ["Hook zu lang"]},
                         "r1", "acc"))
    bus.send(Message("optimization-agent", "all", "insight", "Strategie", {}, "r1", "acc"))
    inbox = bus.inbox("script-writer")
    assert [x.kind for x in inbox] == ["reject", "insight"]          # 'all' erreicht jeden
    assert inbox[0].payload["issues"] == ["Hook zu lang"]
    bus.ack(m.id)
    assert [x.kind for x in bus.inbox("script-writer")] == ["insight"]
    lines = (tmp_path / "run" / "messages.jsonl").read_text().splitlines()
    assert len(lines) == 2 and json.loads(lines[0])["sender"] == "virality-analyst"
    with pytest.raises(ValueError):
        bus.send(Message("a", "b", "gossip", "x"))


# ================================================================== Accounts
def test_accounts_load_and_merge(cfg):
    accs = {a.id: a for a in accounts_mod.list_accounts()}
    assert {"kurz_erklaert", "pov_storys"} <= set(accs)
    ke = accs["kurz_erklaert"]
    assert ke["format"] == "explainer" and ke["posting"]["mode"] == "manual"
    c = ke.cfg(cfg)
    assert c["account"]["id"] == "kurz_erklaert"
    assert c["export"]["output_dir"].endswith("output/kurz_erklaert")
    assert c.visuals.theme == "midnight"
    assert cfg["export"]["output_dir"] != c["export"]["output_dir"]       # Basis bleibt unverändert
    assert accs["pov_storys"]["format"] == "story"


def test_account_validation(sandbox):
    with pytest.raises(FcmError):
        make_account(sandbox, format="podcast")
    with pytest.raises(FcmError):
        make_account(sandbox, posting={"mode": "scraper"})


# ================================================================== 1 Trend-Research
def test_tiktok_trend_analysis_from_real_shape():
    vids = [{"id": str(i), "view_count": 1000 + i, "like_count": 50, "share_count": 2, "comment_count": 1,
             "hashtag_names": ["wissen", "fakten"] if i % 2 else ["wissen"], "music_id": 7 if i < 6 else 8,
             "video_description": "Wusstest du, warum Kraken drei Herzen haben?" if i < 3 else "mein tag"}
            for i in range(10)]
    vids.append({"id": "big", "view_count": 90000, "like_count": 9000, "share_count": 2000, "comment_count": 900,
                 "hashtag_names": ["wissen"], "video_description": "POV: du erfährst das erst jetzt!"})
    a = tiktok.analyze_trends(vids)
    assert a["videos"] == 11
    assert a["hashtags"][0]["tag"] == "wissen" and a["hashtags"][0]["videos"] == 11
    assert a["sounds"][0] == {"music_id": "7", "videos": 6}
    assert [v["id"] for v in a["viral"]] == ["big"]
    why = " ".join(a["viral"][0]["why"])
    assert "Share-Rate" in why and "Hook" in why
    assert any("Watchtime" in n for n in a["notes"])                    # ehrlich: keine Watchtime aus der API
    items = tiktok.trend_items(a)
    assert any(i.source == "tiktok_research" and i.title == "wissen" for i in items)
    assert tiktok.analyze_trends([])["notes"] == ["keine Daten"]


# ================================================================== 2 Viralitäts-Analyse (Ideen)
def test_score_idea_ranks_and_rejects(cfg):
    pb = {}
    good = virality.score_idea({"title": "Warum dein Gehirn dich nachts wach hält", "category": "Psychologie",
                                "score": 80}, pb, [], cfg)
    flat = virality.score_idea({"title": "Bundeshaushalt Tabelle", "category": "Sonstiges", "score": 20}, pb, [], cfg)
    assert 1 <= flat["score"] < good["score"] <= 100
    assert any("Neugier" in r for r in flat["reasons"])
    sens = virality.score_idea({"title": "Warum Krieg", "category": "Psychologie", "score": 90, "sensitive": True},
                               pb, [], cfg)
    assert sens["score"] == 0
    dup = virality.score_idea({"title": "Warum dein Gehirn dich nachts wach hält", "category": "Psychologie",
                               "score": 80}, pb, ["Warum dein Gehirn dich nachts wach hält"], cfg)
    assert dup["score"] < good["score"] and any("schon produziert" in r for r in dup["reasons"])


# ================================================================== 3 Skript (Hooks, A/B)
def test_hook_variants_and_with_hook(cfg):
    s = scriptwriter.load_script(KRAKEN)
    vs = scriptwriter.hook_variants(s, 3)
    assert len(vs) == 3
    agent = [h for h in s.hook_variants if h != s.scenes[0].text]          # der aktuelle Hook ist die Basis
    assert [v["hook"] for v in vs[:len(agent)]] == agent                    # Agent-Hooks zuerst
    d = s.to_dict()
    d["hook_variants"] = []
    vs = scriptwriter.hook_variants(Script.from_dict(d), 3)
    assert len(vs) == 3 and len({v["style"] for v in vs}) == 3 and len({v["hook"] for v in vs}) == 3
    assert s.hook_style not in {v["style"] for v in vs} and s.scenes[0].text not in {v["hook"] for v in vs}
    for v in vs:
        assert len(v["hook"].split()) <= 16
    s2 = scriptwriter.with_hook(s, vs[0]["hook"], vs[0]["style"])
    assert s2.scenes[0].text == vs[0]["hook"] and s.scenes[0].text != vs[0]["hook"]
    assert [x.text for x in s2.scenes[1:]] == [x.text for x in s.scenes[1:]]


def test_revise_offline_adds_open_loop_and_cta(cfg):
    s = scriptwriter.load_script(KRAKEN)
    d = s.to_dict()
    d["scenes"] = [x for x in d["scenes"] if not any(w in x["text"].lower() for w in
                                                     ("aber", "doch", "der grund", "jetzt kommt", "krasseste"))]
    weak = Script.from_dict(d)
    r = scriptwriter.revise_offline(weak, ["kein Open Loop"])
    assert any("eigentliche Grund" in x.text for x in r.scenes)
    assert virality.analyze(r, cfg).score >= virality.analyze(weak, cfg).score


def test_facts_never_mismatch_topic():
    f, src = facts.local_facts("Warum Kraken drei Herzen haben")
    assert len(f) >= 3 and "kraken" in src
    # Regression: „Warum“ allein darf keine fremden Fakten liefern (Akku-Idee bekam Zeigarnik-Fakten)
    assert facts.local_facts("Warum dein Handy-Akku im Winter schneller leer ist") == ([], "")
    ok, hits = facts.topic_match("Warum Flamingos rosa sind", "Flamingos fressen Krebstierchen mit Farbstoffen.")
    assert ok and hits
    assert not facts.topic_match("Handy-Akku im Winter", "Unfertige Aufgaben bleiben im Kopf.")[0]


# ================================================================== 6 Visual / Story-Figuren
def test_story_cast_check_and_sheet(tmp_path):
    story = json.loads(STORY.read_text())
    assert check_cast(story) == []
    bad = copy.deepcopy(story)
    ids = [k for k, v in bad["characters"].items() if not v.get("pov")]
    bad["characters"][ids[1]]["look"] = dict(bad["characters"][ids[0]]["look"])
    bad["characters"][ids[1]]["color"] = bad["characters"][ids[0]]["color"]
    bad["characters"][ids[0]]["look"]["hair"] = "mohawk_xxl"
    issues = " | ".join(check_cast(bad))
    assert "zu ähnlich" in issues and "gibt es nicht" in issues and "Untertitel-Farben" in issues
    out = render_sheet(story, tmp_path / "sheet.png")
    from PIL import Image
    im = Image.open(out)
    assert im.size[0] > 500 and im.size[1] > 300


# ================================================================== Story-Viralität
def test_story_virality_check():
    story = json.loads(STORY.read_text())
    good = analyze_story(story)
    assert good["score"] >= 80, good["issues"]
    weak = {"title": "Einkaufen", "characters": story["characters"],
            "shots": [{"set": "checkout", "cast": [], "lines": [{"who": "ich", "text": "Ich kaufe heute Brot ein und dann gehe ich nach Hause."}]}]}
    w = analyze_story(weak)
    assert w["score"] < 50
    assert any("Umfrage" in i or "Dilemma" in i for i in w["issues"])


# ================================================================== 8 Qualitätskontrolle
GOOD_PKG = {"title": "Warum Kraken drei Herzen haben", "music_source": "synth",
            "tiktok": {"caption": "Warum hat ein Krake drei Herzen? 🐙 #wissen #fakten #natur #lernen",
                       "hashtags": ["wissen", "fakten", "natur", "lernen"]}}
GOOD_TEXT = "Warum hat ein Krake drei Herzen? Zwei Herzen pumpen Blut durch die Kiemen. Kraken haben blaues Blut."


def _failed(checks):
    return {c.name for c in checks if not c.ok and c.severity == "fail"}


def test_qa_text_checks_pass_and_block():
    assert _failed(qa.text_checks(GOOD_PKG, GOOD_TEXT)) == set()
    risky = qa.text_checks(GOOD_PKG, GOOD_TEXT + " Mitmachen beim Gewinnspiel: gratis iPhone!")
    assert "community_richtlinien" in _failed(risky)
    brand = qa.text_checks(GOOD_PKG, GOOD_TEXT + " Wie bei Pokémon.")
    assert "fremde_marken" in _failed(brand)
    music = qa.text_checks({**GOOD_PKG, "music_source": "unlicensed_file"}, GOOD_TEXT)
    assert "musik_rechte" in _failed(music)
    off = qa.text_checks({**GOOD_PKG, "title": "Warum dein Handy-Akku im Winter leer ist"},
                         "Warum dein Handy-Akku im Winter leer ist? Offene Aufgaben bleiben im Kopf. Das ist der Zeigarnik-Effekt.")
    assert "thema_passt" in _failed(off)
    long = qa.text_checks({**GOOD_PKG, "tiktok": {"caption": "x" * 2300, "hashtags": ["a", "b", "c"]}}, GOOD_TEXT)
    assert "caption_laenge" in _failed(long)
    # Wortgrenzen: harmlose Wörter, die ein Risikowort enthalten, lösen nichts aus
    assert "community_richtlinien" not in _failed(qa.text_checks(GOOD_PKG, GOOD_TEXT + " Das Gewinnspielzeug und die Waffeln sind lecker."))


def test_qa_spelling_and_doubles():
    sp = qa.spelling("Das Gehrin arbeitet nachts. Krebstierchen sind rosa.")
    if sp is None:
        pytest.skip("pyspellchecker nicht installiert")
    assert "gehrin" in [w.lower() for w in sp]
    assert "krebstierchen" not in [w.lower() for w in sp]
    assert qa.doubled_words("Das ist ist toll") == ["ist ist"]


def _make_video(path: Path, volume_db: float, seconds: float = 4) -> None:
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"testsrc2=s=1080x1920:r=30:d={seconds}",
                    "-f", "lavfi", "-i", f"sine=frequency=440:duration={seconds}", "-af", f"volume={volume_db}dB",
                    "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest",
                    str(path)], check=True)


def test_qa_auto_fix_loudness_and_cover(tmp_path):
    v = tmp_path / "v.mp4"
    _make_video(v, -25)
    before = qa.loudness(v)["lufs"]
    assert before < -20
    cover = tmp_path / "cover.jpg"
    rep = qa.check_and_fix(v, GOOD_PKG, GOOD_TEXT, min_s=2, max_s=10, cover=cover, out=tmp_path / "qa.json")
    assert "loudness" in rep.fixes_applied and "cover" in rep.fixes_applied
    assert abs(qa.loudness(v)["lufs"] + 14) <= 1.5
    assert rep.passed, [(c.name, c.detail) for c in rep.failures]
    assert json.loads((tmp_path / "qa.json").read_text())["passed"] is True
    wrong = tmp_path / "w.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=1920x1080:r=30:d=3", "-c:v",
                    "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", str(wrong)], check=True)
    r2 = qa.inspect(wrong, GOOD_PKG, GOOD_TEXT, min_s=2, max_s=10)
    assert not r2.passed and "format_9_16" in {c.name for c in r2.failures}


# ================================================================== 9 Posting
def _acc(**over):
    a = copy.deepcopy(accounts_mod.DEFAULTS)
    a["id"] = "testacc"
    for k, v in over.items():
        a[k].update(v)
    return a


def test_next_slot_respects_max_per_day(store):
    acc = _acc(schedule={"slots": ["12:15", "18:40"], "max_per_day": 2, "timezone": "Europe/Berlin"})
    now = dt.datetime(2026, 12, 11, 13, 0, tzinfo=posting._tz("Europe/Berlin"))
    s1 = posting.next_slot(acc, store, {}, now)
    assert s1.strftime("%Y-%m-%d %H:%M") == "2026-12-11 18:40"
    store.add_post(account="testacc", video_id="a", sha256="x", caption_hash="", mode="manual", status="ready_manual",
                   scheduled_at=s1.isoformat(timespec="minutes"), posted_at="", platform_post_id="", bundle="",
                   detail="", created="")
    s2 = posting.next_slot(acc, store, {}, now)
    assert s2.strftime("%Y-%m-%d %H:%M") == "2026-12-12 12:15"
    # gelernte Stunden nur bei echten Daten
    assert posting.slot_times(acc, {"best_post_hours": [20], "learning_active": False}) == ["12:15", "18:40"]
    assert posting.slot_times(acc, {"best_post_hours": [20], "learning_active": True})[0].startswith("20:")


def test_posting_schedule_bundle_and_no_duplicates(tmp_path, store, cfg, monkeypatch):
    v = tmp_path / "vid.mp4"
    v.write_bytes(b"\x00video" * 100)
    cover = tmp_path / "cover.jpg"
    cover.write_bytes(b"jpg")
    pa = posting.PostingAgent(cfg, _acc(), store)
    monkeypatch.setattr(pa, "acc_output", lambda: tmp_path / "out")
    pkg = {"fcm_id": "vid1", "title": "Test", "tiktok": {"caption": "Hallo #a #b #c", "hashtags": ["a", "b", "c"]}}
    p = pa.schedule(v, pkg, cover, {})
    assert p["status"] == "ready_manual"
    b = Path(p["bundle"])
    assert {x.name for x in b.iterdir()} == {"vid.mp4", "cover.jpg", "caption.txt", "post.json", "termin.ics"}
    assert "BEGIN:VEVENT" in (b / "termin.ics").read_text()
    again = pa.schedule(v, pkg, cover, {})
    assert again["duplicate"] and len(store.posts("testacc")) == 1
    other = posting.PostingAgent(cfg, {**_acc(), "id": "acc2"}, store)
    monkeypatch.setattr(other, "acc_output", lambda: tmp_path / "out2")
    p2 = other.schedule(v, {**pkg, "fcm_id": "vid1b"}, cover, {})
    assert json.loads(p2["detail"])["cross_account"] == ["testacc"]


def test_posting_gate_blocks_without_permission(cfg, store, monkeypatch):
    pa = posting.PostingAgent(cfg, _acc(), store)
    g = pa.can_publish()
    assert not g["ok"] and len(g["reasons"]) == 3
    cfg["safety"]["allow_publish"] = True
    monkeypatch.setenv("TT_TEST_TOKEN", "tok")
    pa2 = posting.PostingAgent(cfg, _acc(posting={"mode": "tiktok_api", "token_env": "TT_TEST_TOKEN"}), store)
    assert pa2.can_publish() == {"ok": True, "reasons": []}


class FakeResp:
    def __init__(self, data=None, status=200):
        self.status_code, self._d = status, data if data is not None else {}
        self.content = json.dumps(self._d).encode()

    def json(self):
        return self._d


class FakeTikTok:
    """Simuliert die offizielle Content Posting API (Antwortformat laut Doku)."""

    def __init__(self, privacy=("SELF_ONLY",)):
        self.calls, self.puts, self.privacy = [], [], list(privacy)

    def post(self, url, headers=None, data=None, timeout=None):
        path = url.split("/v2")[1]
        body = json.loads(data)
        self.calls.append((path, body))
        ok = {"error": {"code": "ok", "message": ""}}
        if path == "/post/publish/creator_info/query/":
            return FakeResp({"data": {"privacy_level_options": self.privacy, "comment_disabled": False}, **ok})
        if path == "/post/publish/video/init/":
            return FakeResp({"data": {"publish_id": "pub_123", "upload_url": "https://upload.example/x"}, **ok})
        if path == "/post/publish/status/fetch/":
            return FakeResp({"data": {"status": "PUBLISH_COMPLETE", "publicaly_available_post_id": [777]}, **ok})
        return FakeResp({"error": {"code": "not_found"}}, 404)

    def put(self, url, data=None, timeout=None, headers=None):
        self.puts.append(headers)
        return FakeResp({}, 201)


def test_tiktok_poster_official_flow(tmp_path):
    v = tmp_path / "v.mp4"
    v.write_bytes(b"0" * 2048)
    fake = FakeTikTok()
    pid = posting.TikTokPoster("tok", fake).publish(v, "Caption #a", "SELF_ONLY")
    assert pid == "pub_123"
    assert [c[0] for c in fake.calls] == ["/post/publish/creator_info/query/", "/post/publish/video/init/"]
    init = fake.calls[1][1]
    assert init["source_info"] == {"source": "FILE_UPLOAD", "video_size": 2048, "chunk_size": 2048, "total_chunk_count": 1}
    assert init["post_info"]["privacy_level"] == "SELF_ONLY"
    assert fake.puts[0]["Content-Range"] == "bytes 0-2047/2048"
    with pytest.raises(FcmError):                       # Privatsphäre, die das Konto nicht erlaubt
        posting.TikTokPoster("tok", fake).publish(v, "x", "PUBLIC_TO_EVERYONE")


def test_publish_due_requires_approval(tmp_path, cfg, store, monkeypatch):
    cfg["safety"]["allow_publish"] = True
    monkeypatch.setenv("TT_TEST_TOKEN", "tok")
    fake = FakeTikTok()
    acc = _acc(posting={"mode": "tiktok_api", "token_env": "TT_TEST_TOKEN"})
    pa = posting.PostingAgent(cfg, acc, store, session=fake)
    monkeypatch.setattr(pa, "acc_output", lambda: tmp_path / "out")
    v = tmp_path / "v.mp4"
    v.write_bytes(b"1" * 4096)
    p = pa.schedule(v, {"fcm_id": "v1", "tiktok": {"caption": "c #a #b #c"}}, None, {},
                    now=dt.datetime(2026, 1, 1, 8, 0, tzinfo=dt.timezone.utc))
    assert p["status"] == "awaiting_approval"
    later = dt.datetime(2026, 2, 1, tzinfo=dt.timezone.utc)
    res = pa.publish_due(approve=False, now=later)
    assert res[0]["blocked"] == ["keine Freigabe (--approve)"] and not fake.calls
    res = pa.publish_due(approve=True, now=later)
    assert res[0]["status"] == "processing" and res[0]["platform_post_id"] == "pub_123"
    pa.refresh()
    assert store.posts("testacc")[0]["status"] == "published"
    assert pa.publish_due(approve=True, now=later) == []          # nie doppelt posten


# ================================================================== Master (Koordination, Schleifen, Vollständigkeit)
def _fake_trends(master, ideas):
    master.trend.run = lambda: {"ideas": ideas, "idea_count": len(ideas), "sources_ok": ["seeds"],
                                "skipped_sources": [], "top": [i["title"] for i in ideas[:5]]}


IDEAS = [{"title": "Warum dein Gehirn Gesichter in Steckdosen sieht", "category": "Psychologie", "score": 90,
          "sensitive": False},
         {"title": "Warum Katzen schnurren", "category": "Natur", "score": 85, "sensitive": False},
         {"title": "Steuertabelle", "category": "Sonstiges", "score": 5, "sensitive": False}]


def test_master_waits_for_claude_agent_and_is_complete(sandbox, store):
    acc = make_account(sandbox)
    m = master_mod.Master(acc, store=store, run_id="t1")
    _fake_trends(m, IDEAS)

    def needs(idea):
        raise NeedsAgent("script-writer", f"Skript zu {idea['title']}", {"idea": idea})
    m.writer.write = needs
    st = m.run(1)
    assert st["status"] == "complete", st["verification"]
    assert [v["status"] for v in st["videos"]] == ["waiting_for_agent", "waiting_for_agent"]   # max. Kandidaten über Ziel
    assert st["videos"][0]["steps"]["skript"]["status"] == "waiting_for_agent"
    tasks = [x for x in m.bus.query(recipient="script-writer", run_id="t1") if x.kind == "task" and x.subject == "Skript benötigt"]
    assert len(tasks) == 2
    assert any(x.kind == "reject" for x in m.bus.query(recipient="trend-researcher", run_id="t1"))  # schwache Idee abgelehnt
    assert st["steps"]["lernen"]["detail"].startswith("keine echten Kennzahlen")
    assert (m.dir / "report.md").exists() and (m.dir / "state.json").exists()
    assert (sandbox / "data/accounts/testacc/strategy.json").exists()


def test_master_rejects_weak_script_after_correction_loop(sandbox, store, monkeypatch):
    acc = make_account(sandbox, production={"max_script_rounds": 2, "min_virality_score": 99})
    m = master_mod.Master(acc, store=store, run_id="t2")
    _fake_trends(m, IDEAS[:1])
    monkeypatch.setattr(master_mod, "Pipeline", lambda *a, **k: SimpleNamespace(
        step_prepare=lambda learn=True: SimpleNamespace(work=sandbox / "work")))
    script = scriptwriter.load_script(KRAKEN)
    s = script.to_dict()
    s["topic"] = s["title"] = IDEAS[0]["title"]
    s["scenes"][1]["text"] = "Dein Gehirn sieht Gesichter in Steckdosen."
    m.writer.write = lambda idea: {"script": Script.from_dict(s), "source": "test"}
    improved = []
    orig = m.writer.improve
    m.writer.improve = lambda sc, rep, idea: improved.append(rep["score"]) or orig(sc, rep, idea)
    st = m.run(1)
    v = st["videos"][0]
    assert v["status"] == "rejected" and "Viralitäts-Ziel" in v["reason"]
    assert len(improved) == 2                                             # Korrekturschleife lief 2×
    hist = [h["round"] for h in v["steps"]["skript"]["history"]]
    assert hist[:3] == [0, 1, 2]
    assert len(v["steps"]["skript"]["ab_variants"]) == 3                  # A/B-Hooks wurden versucht
    rejects = [x for x in m.bus.query(run_id="t2") if x.kind == "reject" and x.sender == "virality-analyst"]
    assert len(rejects) >= 3
    assert st["status"] == "complete"
    assert all(s["status"] in master_mod.TERMINAL for s in v["steps"].values())


def _fake_production(m, sandbox, qa_reports):
    """Pipeline/Agenten durch Attrappen ersetzen: prüft nur die Steuerlogik des Masters."""
    calls = {"render": 0, "voice": 0, "visual": 0, "qa": 0, "register": 0, "posting": 0}
    ctx = SimpleNamespace(work=sandbox / "w", video=sandbox / "v.mp4", out_dir=sandbox, package={"tiktok": {"caption": "c", "hashtags": []}},
                          script=SimpleNamespace(full_text="Text"), plan={"words": [{"end": 1.0}]},
                          vt=SimpleNamespace(duration=2.0), mixinfo={"music_source": "synth"})
    pipe = SimpleNamespace(step_prepare=lambda learn=True: ctx, step_register=lambda c: calls.__setitem__("register", calls["register"] + 1))
    m._script_loop = lambda v, idea, c, p: v["steps"]["skript"].update(status="done")
    m.voice.run = lambda p, c: calls.__setitem__("voice", calls["voice"] + 1) or {"ok": 1}
    m.visual.run = lambda p, c: calls.__setitem__("visual", calls["visual"] + 1) or {"ok": 1}
    m.editor.run = lambda p, c: calls.__setitem__("render", calls["render"] + 1) or {"ok": 1}
    m.seo.explainer = lambda p, c: {"tiktok": {"caption": "c", "hashtags": []}}

    def qa_run(*a, **k):
        r = qa_reports[min(calls["qa"], len(qa_reports) - 1)]
        calls["qa"] += 1
        return r
    m.qa.run = qa_run
    m.qa.gate_text = lambda pkg, text, known=None: []
    m.poster.run = lambda *a, **k: calls.__setitem__("posting", calls["posting"] + 1) or {
        "status": "ready_manual", "scheduled_at": "x", "published_now": []}
    return pipe, calls


def _report(*checks):
    r = qa.QAReport(video="v", checks=list(checks))
    r.passed = not r.failures
    return r


def test_master_qa_loop_rerenders_then_blocks(sandbox, store, monkeypatch):
    acc = make_account(sandbox, production={"max_qa_rounds": 2})
    m = master_mod.Master(acc, store=store, run_id="t3")
    _fake_trends(m, IDEAS[:1])
    bad = _report(qa.Check("schwarzbild", False, fix="rerender"))
    pipe, calls = _fake_production(m, sandbox, [bad])
    monkeypatch.setattr(master_mod, "Pipeline", lambda *a, **k: pipe)
    st = m.run(1)
    v = st["videos"][0]
    assert v["status"] == "blocked"
    assert calls["render"] == 3 and calls["visual"] == 1 and calls["posting"] == 0
    assert v["steps"]["posting"]["status"] == "blocked"
    fixes = [x for x in m.bus.query(run_id="t3") if x.kind == "fix" and x.recipient == "video-editor"]
    assert len(fixes) == 2
    assert st["status"] == "complete"


def test_master_qa_fix_then_pass_posts_once(sandbox, store, monkeypatch):
    acc = make_account(sandbox, production={"max_qa_rounds": 2})
    m = master_mod.Master(acc, store=store, run_id="t4")
    _fake_trends(m, IDEAS[:1])
    pause = _report(qa.Check("pausen", False, "warn", fix="edit:pausen_kuerzen"))
    ok = _report(qa.Check("lautheit", True))
    pipe, calls = _fake_production(m, sandbox, [pause, ok])
    monkeypatch.setattr(master_mod, "Pipeline", lambda *a, **k: pipe)
    sp = float(m.cfg["voice"].get("sentence_pause", 0.12))
    st = m.run(1)
    assert st["videos"][0]["status"] == "scheduled"
    assert calls["render"] == 2 and calls["posting"] == 1 and calls["register"] == 1
    assert float(m.cfg["voice"]["sentence_pause"]) < sp                  # Editor hat Pausen gestrafft
    assert st["videos"][0]["steps"]["posting"]["status"] == "done"


def test_master_step_retry_and_failure(sandbox, store):
    acc = make_account(sandbox)
    m = master_mod.Master(acc, store=store, run_id="t5")
    holder = {"steps": {}}
    n = {"i": 0}

    def flaky():
        n["i"] += 1
        if n["i"] == 1:
            raise RuntimeError("kurzer Aussetzer")
        return 42
    assert m.step(holder, "x", flaky, "video-editor", retries=1) == 42
    assert holder["steps"]["x"]["status"] == "done" and holder["steps"]["x"]["attempts"] == 2
    with pytest.raises(master_mod.StepFailed):
        m.step(holder, "y", lambda: 1 / 0, "video-editor", retries=1)
    assert holder["steps"]["y"]["status"] == "failed"
    errs = [x for x in m.bus.query(run_id="t5") if x.kind == "error"]
    assert len(errs) == 3


def test_master_verify_flags_forgotten_steps(sandbox, store):
    acc = make_account(sandbox)
    m = master_mod.Master(acc, store=store, run_id="t6")
    m.state["videos"].append({"idea": {"title": "x"}, "steps": {"skript": {"status": "done"}}, "status": "running"})
    ver = m.verify()
    assert not ver["complete"]
    assert "trends" in ver["open"] and "video1.voiceover (fehlt)" in ver["open"]


def test_master_trend_failure_marks_run_steps(sandbox, store):
    acc = make_account(sandbox)
    m = master_mod.Master(acc, store=store, run_id="t7")

    def boom():
        raise FcmError("alle Quellen leer")
    m.trend.run = boom
    st = m.run(1)
    assert st["steps"]["trends"]["status"] == "failed"
    assert st["steps"]["ideen_bewerten"]["status"] == "skipped"
    assert st["status"] == "complete" and "alle Quellen leer" in st["abort_reason"]


def test_master_story_needs_writer_then_rejects_weak(sandbox, store):
    acc = make_account(sandbox, id="storyacc", format="story", production={"min_virality_score": 80})
    m = master_mod.Master(acc, store=store, run_id="s1")
    _fake_trends(m, IDEAS)
    st = m.run(1)
    assert st["videos"][0]["status"] == "waiting_for_agent"
    assert st["steps"]["ideen_bewerten"]["status"] == "skipped"
    assert any(x.recipient == "story-writer" and x.kind == "task" for x in m.bus.query(run_id="s1"))
    weak = {"title": "Einkaufen", "characters": json.loads(STORY.read_text())["characters"],
            "shots": [{"set": "checkout", "cast": [], "lines": [{"who": "ich", "text": "Ich kaufe Brot."}]}]}
    (acc.dir("queue") / "weak.json").write_text(json.dumps(weak))
    m2 = master_mod.Master(acc, store=store, run_id="s2")
    _fake_trends(m2, IDEAS)
    st2 = m2.run(1)
    assert st2["videos"][0]["status"] == "rejected"
    assert (acc.dir("queue", "done") / "weak.json").exists()
    assert any(x.recipient == "story-writer" and x.kind == "reject" for x in m2.bus.query(run_id="s2"))
    assert st2["status"] == "complete"
