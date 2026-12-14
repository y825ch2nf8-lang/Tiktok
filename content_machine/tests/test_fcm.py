"""Tests für alle Produktionsschritte (ohne Netzwerk). Ausführen: python -m pytest -q"""
from __future__ import annotations

import copy
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from fcm.agents import scriptwriter, seo, virality  # noqa: E402
from fcm.agents.visuals import THEMES, draw_icon, procedural_background  # noqa: E402
from fcm.agents.voice import distribute, split_sentences  # noqa: E402
from fcm.analytics.importers import _num, import_csv  # noqa: E402
from fcm.analytics.store import Store  # noqa: E402
from fcm.config import load_config  # noqa: E402
from fcm.learning import optimizer  # noqa: E402
from fcm.models import Scene, Script  # noqa: E402
from fcm.pipeline import make_srt  # noqa: E402
from fcm.render.frames import Renderer, format_number, parse_number  # noqa: E402
from fcm.research import trends  # noqa: E402

KRAKEN = ROOT / "examples" / "kraken_script.json"


@pytest.fixture()
def cfg():
    return load_config()


# ------------------------------------------------------------------ Trend-Research
GOOGLE_RSS = """<?xml version="1.0"?><rss xmlns:ht="https://trends.google.com/trending/rss" version="2.0"><channel>
<item><title>Nordlichter</title><ht:approx_traffic>200.000+</ht:approx_traffic><link>https://x</link>
<ht:news_item><ht:news_item_title>Polarlichter heute Nacht über Deutschland sichtbar</ht:news_item_title></ht:news_item></item>
<item><title>Bitcoin Kurs</title><ht:approx_traffic>50.000+</ht:approx_traffic></item></channel></rss>"""


def test_parse_google_trends():
    items = trends.parse_google_trends_rss(GOOGLE_RSS)
    assert [i.title for i in items] == ["Nordlichter", "Bitcoin Kurs"]
    assert items[0].score > items[1].score
    assert items[0].meta["news"][0].startswith("Polarlichter")


def test_parse_youtube_reddit_wiki_hn():
    yt = trends.parse_youtube_videos({"items": [{"id": "abc", "snippet": {"title": "Psychologie Trick", "publishedAt": "2026-12-10T10:00:00Z"},
                                                 "statistics": {"viewCount": "500000"}}]}, "youtube_trending")
    assert yt[0].url.endswith("abc") and yt[0].meta["views"] == 500000
    rd = trends.parse_reddit({"data": {"children": [{"data": {"title": "TIL that octopuses have three hearts", "score": 900,
                                                              "permalink": "/r/x", "num_comments": 5}}]}}, "todayilearned")
    assert rd[0].title == "octopuses have three hearts"
    wk = trends.parse_wikipedia_top({"items": [{"articles": [{"article": "Hauptseite", "views": 9}, {"article": "Kraken", "views": 5}]}]}, 10)
    assert [w.title for w in wk] == ["Kraken"]
    hn = trends.parse_hackernews({"hits": [{"title": "New AI chip", "points": 300, "url": "u"}]})
    assert hn[0].score == 1.0


def test_rank_merges_sources_and_filters_sensitive(cfg):
    items = [trends.TrendItem("Kraken haben drei Herzen", "reddit", 0.6),
             trends.TrendItem("Kraken haben drei Herzen – warum?", "youtube_shorts", 0.5),
             trends.TrendItem("Schauspieler gestorben", "google_trends", 1.0),
             trends.TrendItem("Inflation und dein Geld", "google_trends", 0.4)]
    ranked = trends.rank(items, cfg)
    top = ranked[0]
    assert "Kraken" in top["title"] and len(top["sources"]) == 2
    assert next(r for r in ranked if "gestorben" in r["title"])["sensitive"]
    assert next(r for r in ranked if "Inflation" in r["title"])["category"] == "Geld"


def test_seeds_available(cfg):
    assert len(trends.TrendResearcher(cfg).seeds()) > 10


# ------------------------------------------------------------------ Skript & Viralität
def test_example_script_valid_and_viral(cfg):
    s = scriptwriter.load_script(KRAKEN)
    assert scriptwriter.validate(s, cfg) == []
    rep = virality.analyze(s, cfg)
    assert rep.score >= 80, rep


def test_bad_script_scores_low(cfg):
    s = Script(topic="x", hook="", scenes=[Scene(text="Hallo und willkommen zu meinem Video, heute erzähle ich euch "
                                                      "etwas über ein sehr interessantes Thema aus der Naturwissenschaft.",
                                                 layout="fact")])
    rep = virality.analyze(s, cfg)
    assert rep.score < 50 and rep.issues


def test_validation_errors(cfg):
    s = Script(topic="x", hook="", scenes=[Scene(text="a", layout="chart", items=["a", "b"], values=[1])])
    errs = scriptwriter.validate(s, cfg)
    assert any("values" in e for e in errs)


def test_offline_writer(cfg):
    facts = ["Kraken haben drei Herzen.", "Ihr Blut ist blau, weil es Kupfer enthält.",
             "Rund 500 Millionen Nervenzellen hat ein Krake.", "Zwei Drittel davon sitzen in den Armen."]
    s = scriptwriter.write_offline(cfg, "Warum haben Kraken drei Herzen?", facts, {})
    assert scriptwriter.validate(s, cfg) == []
    assert s.scenes[0].layout == "hook" and s.scenes[-1].layout == "cta"
    with pytest.raises(Exception):
        scriptwriter.write_offline(cfg, "x", [], {})


def test_paid_llm_disabled_by_default(cfg, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "dummy")
    assert scriptwriter.llm_available(cfg) is False


# ------------------------------------------------------------------ Voice / Untertitel
def test_distribute_and_sentences():
    w = distribute(["kurz", "Donaudampfschiff"], 1.0, 3.0)
    assert w[0][1] == 1.0 and abs(w[-1][2] - 3.0) < 1e-9 and (w[1][2] - w[1][1]) > (w[0][2] - w[0][1])
    assert split_sentences("Eins. Zwei? Drei!") == ["Eins.", "Zwei?", "Drei!"]


def test_srt():
    words = [{"text": "Hallo", "start": 0.0, "end": 0.4, "scene": 0}, {"text": "Welt.", "start": 0.4, "end": 0.9, "scene": 0}]
    assert "00:00:00,000 --> 00:00:00,900" in make_srt(words)


# ------------------------------------------------------------------ Rendering
def test_numbers():
    assert parse_number("500 Mio.")[1] == 500
    assert parse_number("86,5 %")[1] == 86.5
    assert parse_number("1.200")[1] == 1200
    assert format_number(1200, 0, True) == "1.200"
    assert format_number(86.5, 1, False) == "86,5"


def test_icons_and_background():
    for name in ["heart", "brain", "money", "clock", "eye", "bolt", "globe", "warning", "star", "rocket", "chart", "check", "cross", "?"]:
        assert draw_icon(name, 64, (255, 255, 255)).size == (64, 64)
    bg = procedural_background(108, 192, THEMES["midnight"], 1, "heart")
    assert bg.size == (int(108 * 1.15), int(192 * 1.15))


def test_renderer_all_layouts(tmp_path, cfg):
    s = scriptwriter.load_script(KRAKEN)
    s.scenes.append(Scene(text="Chart", layout="chart", headline="Vergleich", items=["A", "B"], values=[3, 7]))
    s.scenes.append(Scene(text="Zitat", layout="quote", headline="Ein Satz"))
    t, words, scenes = 0.0, [], []
    for i, sc in enumerate(s.scenes):
        bg = tmp_path / f"bg{i}.png"
        procedural_background(216, 384, THEMES["neon"], i, sc.icon).save(bg)
        sc.start, sc.end = t, t + 2.0
        for k, tok in enumerate(sc.text.split()):
            words.append({"text": tok, "start": t + 0.1 + k * 0.15, "end": t + 0.25 + k * 0.15, "scene": i})
        scenes.append(dict(sc.__dict__, bg=str(bg)))
        t += 2.0
    plan = {"w": 216, "h": 384, "fps": 10, "duration": t, "theme": "neon", "render": dict(cfg.render),
            "captions": dict(cfg.captions), "scenes": scenes, "words": words}
    r = Renderer(plan)
    for k in range(int(t * 10)):
        im = r.frame(k / 10)
        assert im.size == (216, 384)


# ------------------------------------------------------------------ SEO
def test_seo(cfg):
    meta = seo.build(scriptwriter.load_script(KRAKEN), cfg, {}, 31.0)
    assert len(meta["tiktok"]["hashtags"]) <= cfg.export.max_hashtags
    assert meta["youtube_shorts"]["title"].endswith("#shorts") and "Quellen" in meta["youtube_shorts"]["description"]
    assert "31 Sekunden" in meta["tiktok"]["caption"]


# ------------------------------------------------------------------ Analytics & Lernen
def test_number_parsing_import():
    assert _num("12.345") == 12345 and _num("1,2K") == 1200 and _num("0:23") == 23 and _num("45,5%") == 45.5
    assert _num("1.234,5") == 1234.5 and _num("") is None


def test_csv_import(tmp_path):
    st = Store(tmp_path / "t.sqlite")
    st.add_video("v1", title="Warum Kraken drei Herzen haben", duration=30, features={}, created="2026-12-01")
    csv = tmp_path / "tiktok.csv"
    csv.write_text("Video title;Video views;Shares;New followers;Average watch time;Posted\n"
                   "Warum Kraken drei Herzen haben #wissen;12.400;310;95;0:17;2026-12-01\n"
                   "Unbekanntes Video;100;1;0;0:05;2026-12-02\n", encoding="utf-8")
    res = import_csv(st, csv, "tiktok")
    assert res == {"imported": 1, "unmatched": 1}
    m = st.latest_metrics()[0]
    assert m["views"] == 12400 and m["avg_watch_seconds"] == 17


def test_learning_recovers_planted_effect(tmp_path, cfg, monkeypatch):
    """Simulierte Daten mit eingebautem Effekt: 'shock'-Hooks sind besser -> Lernprozess muss das finden."""
    import random
    monkeypatch.setattr(optimizer, "resolve", lambda p: tmp_path / Path(p).name)
    st = Store(tmp_path / "l.sqlite")
    rnd = random.Random(3)
    for k in range(40):
        hs = ["shock", "question", "story"][k % 3]
        q = {"shock": 75, "question": 50, "story": 30}[hs] + rnd.gauss(0, 5)
        st.add_video(f"v{k}", title=f"V{k}", duration=30, virality=q, created="2026-12-01",
                     features={"hook_style": hs, "category": "Natur"})
        st.add_metrics(f"v{k}", "tiktok", "2026-12-10", views=int(1000 * q), shares=int(q * 3), follows=int(q),
                       avg_watch_pct=q, posted_at=f"2026-12-0{1 + k % 9}T{17 + k % 3}:00:00")
    pb = optimizer.learn(st, cfg, seed=1)
    assert pb["learning_active"]
    assert pb["recommendations"]["hook_style"] == "shock"
    assert pb["virality_correlation"] > 0.8
    assert (tmp_path / "playbook.json").exists()


def test_variant_applies(cfg):
    c = copy.deepcopy(cfg)
    v = optimizer.next_variant({}, c, seed=5)
    optimizer.apply_variant(c, v)
    assert c["visuals"]["theme"] == v["theme"] and c["script"]["target_seconds"] == v["target_seconds"]


def test_n8n_workflows_valid():
    for f in (ROOT / "workflows" / "n8n").glob("*.json"):
        wf = json.loads(f.read_text(encoding="utf-8"))
        names = {n["name"] for n in wf["nodes"]}
        for src, conn in wf["connections"].items():
            assert src in names
            assert all(t["node"] in names for t in conn["main"][0])


def test_categorize_whole_words():
    assert trends.categorize("Warum sind Flamingos rosa? Algen und kleine Krebse") == "Natur"   # nicht "Geschichte" wegen "war"
    assert trends.categorize("Krieg der Römer") == "Geschichte"


def test_offline_hooks_for_question_topics(cfg):
    facts = ["Flamingos werden grau geboren.", "Ihre Farbe kommt aus Algen."]
    for style in ("myth", "you", "question", "shock"):
        s = scriptwriter.write_offline(cfg, "Warum sind Flamingos rosa?", facts, {"recommendations": {"hook_style": style}})
        assert "über Warum" not in s.hook and "Flamingos" in s.hook


def test_list_items_appear_in_order(cfg):
    scenes = [{"start": 0.0, "end": 6.0, "layout": "list", "headline": "x", "items": ["Krabbeln: a", "Schwimmen: b", "Folge: c"], "bg": ""}]
    words = [{"text": t, "start": s, "end": s + 0.2, "scene": 0} for t, s in [("Krabbeln", 0.5), ("Schwimmen", 4.0)]]
    plan = {"w": 108, "h": 192, "fps": 10, "duration": 6.0, "theme": "midnight", "render": dict(cfg.render),
            "captions": dict(cfg.captions), "scenes": scenes, "words": words}
    times = Renderer(plan)._item_times(0, scenes[0]["items"])
    assert times == sorted(times) and times[1] >= 3.8


# ------------------------------------------------------------------ earshot
def test_earshot_sfx_aligned_or_fallback():
    """earshot-Effekte haben Spitze und Pegel wie der eingebaute Effekt; ohne earshot greift builtin."""
    import numpy as np
    from fcm.agents import earshot_sfx, sound
    from fcm.config import load_config
    cfg = load_config()
    cfg["audio"]["earshot_cache"] = None
    get = sound.sfx_source(cfg)
    for kind in ("whoosh", "pop", "impact", "riser", "ding", "tick"):
        ref = sound.sfx(kind, 1)
        x = get(kind, 1)
        assert x.dtype == np.float32 and len(x) > 0
        if get.provider == "earshot":
            assert abs(int(np.abs(x).argmax()) - int(np.abs(ref).argmax())) <= 1
            assert abs(float(np.abs(x).max()) - float(np.abs(ref).max())) < 1e-3
    cfg["audio"]["sfx_provider"] = "builtin"
    assert sound.sfx_source(cfg).provider == "builtin"
    # unbekannte ID -> None -> builtin
    assert earshot_sfx.matched("whoosh", 0, sound.sfx("whoosh"), 44100, {"whoosh": "gibt/esnicht"}) is None


# ------------------------------------------------------------------ POV-Story
def test_story_chunks_mask_and_frame():
    import numpy as np
    from fcm.story import cartoon, produce
    from fcm.story.render import StoryRenderer
    words = [("Die", 0.0, 0.2), ("Oma", 0.2, 0.5), ("hinter", 0.5, 0.8), ("mir.", 0.8, 1.1), ("Ich", 1.3, 1.5)]
    ch = produce.chunks(words)
    assert ch[0]["text"] == "Die Oma hinter" and ch[1]["text"] == "mir." and ch[-1]["text"] == "Ich"
    tone = np.sin(np.arange(44100) / 44100 * 2 * np.pi * 200).astype(np.float32)
    m = produce.talk_mask(np.concatenate([np.zeros(22050, np.float32), tone]))
    assert "1" in m and m[:10] == "0" * 10
    for e in cartoon.EXPRS:
        assert cartoon.draw_character({}, e, "open").size == (cartoon.CW, cartoon.CH)
    plan = {"fps": 30, "w": 1080, "h": 1920, "duration": 2.0, "pov": {}, "caption_y": 0.63,
            "characters": {"a": {"color": "#FFD43B", "look": {"hair": "bun"}}},
            "shots": [{"set": "checkout", "start": 0, "end": 1, "camera": "push", "hand": {"prop": "bon"},
                       "cast": [{"id": "a"}], "screen": [{"at": 0, "text": "1,00 €"}],
                       "lines": [{"who": "a", "start": 0.1, "end": 0.9, "talk": "1010101010", "expr": {},
                                  "chunks": [{"text": "Hallo du", "start": 0.1, "end": 0.9}]}]},
                      {"set": "aisle", "start": 1, "end": 1.5, "cast": [{"id": "a", "z_from": 3, "z_to": 1, "walk": True}],
                       "lines": []}],
            "poll": {"start": 1.5, "question": "WAS?", "a": "JA", "b": "NEIN"},
            "title_card": {"lines": ["POV: Test"], "chip": "TEIL 1", "until": 1.0}}
    r = StoryRenderer(plan)
    for t in (0.3, 1.2, 1.9):
        f = r.frame(t)
        assert f.shape == (1920, 1080, 3) and f.std() > 5


def test_story_load_take_uses_word_timings(tmp_path):
    import wave
    import numpy as np
    from fcm.story import produce
    tone = (np.sin(np.arange(44100) / 44100 * 2 * np.pi * 220) * 12000).astype(np.int16)
    with wave.open(str(tmp_path / "l01.wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(44100); w.writeframes(tone.tobytes())
    (tmp_path / "l01.words.json").write_text(json.dumps({"words": [["HALLO", 0.1, 0.4], ["du!", 0.5, 0.9]]}))
    audio, words = produce.load_take("l01.wav", "Hallo du!", tmp_path)
    assert abs(len(audio) / produce.SR - 1.0) < 0.02
    assert words == [("Hallo", 0.1, 0.4), ("du!", 0.5, 0.9)]
    (tmp_path / "l01.words.json").unlink()
    _, words = produce.load_take("l01.wav", "Hallo du da", tmp_path)
    assert len(words) == 3 and words[-1][2] <= 1.01


def test_story_load_take_trims_silence_and_shifts_words(tmp_path):
    """ElevenLabs-Takes haben Stille an den Rändern – sie wird abgeschnitten, Wort-Timings wandern mit."""
    import wave
    import numpy as np
    from fcm.story import produce
    sr = 44100
    tone = np.sin(np.arange(sr) / sr * 2 * np.pi * 220) * 12000
    pcm = np.concatenate([np.zeros(int(0.3 * sr)), tone, np.zeros(int(0.5 * sr))]).astype(np.int16)
    with wave.open(str(tmp_path / "l02.wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm.tobytes())
    (tmp_path / "l02.words.json").write_text(json.dumps({"words": [["[calm]", 0, 0.1], ["Hallo", 0.3, 0.8], ["du!", 0.9, 1.3]][1:]}))
    audio, words = produce.load_take("l02.wav", "Hallo du!", tmp_path)
    assert abs(len(audio) / produce.SR - 1.12) < 0.04          # 1 s Ton + 0,03 vorn + 0,09 hinten
    assert abs(words[0][1] - 0.03) < 0.02 and words[-1][2] <= len(audio) / produce.SR + 1e-6
    raw, _ = produce.load_take("l02.wav", "Hallo du!", tmp_path, trim=False)
    assert abs(len(raw) / produce.SR - 1.8) < 0.02


def test_story_take_squeezes_long_inner_pauses(tmp_path):
    """take_max_pause: 0,8 s Pause mitten im Take wird auf ~0,2 s gekürzt, das zweite Wort rückt nach vorn."""
    import wave
    import numpy as np
    from fcm.story import produce
    sr = 44100
    tone = np.sin(np.arange(int(0.5 * sr)) / sr * 2 * np.pi * 220) * 12000
    pcm = np.concatenate([tone, np.zeros(int(0.8 * sr)), tone]).astype(np.int16)
    with wave.open(str(tmp_path / "l03.wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm.tobytes())
    (tmp_path / "l03.words.json").write_text(json.dumps({"words": [["Tausend.", 0.0, 0.5], ["Bar.", 1.3, 1.8]]}))
    full, _ = produce.load_take("l03.wav", "Tausend. Bar.", tmp_path, trim=False)
    audio, words = produce.load_take("l03.wav", "Tausend. Bar.", tmp_path, trim=False, max_pause=0.2)
    assert abs((len(full) - len(audio)) / produce.SR - 0.6) < 0.03
    assert words[0] == ("Tausend.", 0.0, 0.5)
    assert abs(words[1][1] - 0.7) < 0.03 and words[1][2] <= len(audio) / produce.SR + 1e-6


def test_story_mix_levels_and_punch_stops():
    """Pegel aus Messung (Skill editing-videos) und Musik-Stopp vor Pointen."""
    import numpy as np
    from fcm.story import produce
    sr = produce.SR
    t = np.arange(sr * 2) / sr
    voice = (0.3 * np.sin(2 * np.pi * 220 * t)).astype(np.float32)
    music = (0.3 * np.sin(2 * np.pi * 110 * t)).astype(np.float32)
    v, m = produce._lufs(voice), produce._lufs(music)
    g = produce._gain_for(v, 20.0, m)
    assert abs(produce._lufs(music * g) - (v - 20.0)) < 0.6
    assert produce._gain_for(v, 20.0, -120.0) == 0.0
    curve = produce.punch_stops(sr * 3, [(1.0, 1.5)])
    assert curve[int(0.5 * sr)] == 1.0 and curve[int(1.2 * sr)] < 0.2 and curve[int(2.5 * sr)] == 1.0
    sil = np.concatenate([np.zeros(sr // 2, np.float32), voice[: sr // 2]])
    assert len(produce._trim_head(sil)) < sr * 0.52


def test_story_chunks_carry_word_timings_for_karaoke():
    from fcm.story import produce
    ch = produce.chunks([("Rein", 0.0, 0.3), ("damit,", 0.3, 0.7), ("Hohlbirne.", 0.8, 1.4)])
    assert ch[0]["words"][0][0] == "Rein" and all(len(w) == 3 for c in ch for w in c["words"])


def test_story_takes_are_level_matched_whisper_stays_quieter():
    """Takes: gleiche Dialog-Lautheit, Flüstern bewusst 4,5 dB darunter (editing-videos)."""
    import numpy as np
    from fcm.story import produce
    sr = produce.SR
    t = np.arange(sr) / sr
    loud = (np.sin(2 * np.pi * 220 * t) * 0.5).astype(np.float32)
    quiet = loud * np.float32(0.05)
    mx = produce.MIX_DEFAULTS
    a = produce._lufs(produce._level_take(loud, "angry", mx))
    b = produce._lufs(produce._level_take(quiet * 4, "calm", mx))
    w = produce._lufs(produce._level_take(quiet * 2, "whisper", mx))   # innerhalb der ±9-dB-Grenze
    assert abs(a - mx["take_lufs"]) < 0.5 and abs(b - mx["take_lufs"]) < 0.5
    assert abs((a - w) - mx["whisper_under"]) < 0.5


def test_story_style_e_sprites_states_differ():
    import numpy as np
    from fcm.story import illus
    fig = {"hair": "short", "top": "vest", "top2": "#C8322B", "back_text": "KAUFHALLE"}
    a = illus.sprite(fig, "du", 0.5, "neutral")
    assert a.size == (300, 500)
    alpha = np.asarray(a)[:, :, 3]
    assert alpha[int(illus.FOOT * 0.5) - 20].max() > 0          # Füße stehen auf der Fußlinie
    assert alpha[: int(60 * 0.5)].max() == 0                      # über dem Kopf ist frei
    talk = illus.sprite(fig, "du", 0.5, "neutral", talk=True)
    back = illus.sprite(fig, "du", 0.5, "neutral", back=True)
    run = illus.sprite(fig, "du", 0.5, "neutral", step=1)
    for other in (talk, back, run):
        assert np.abs(np.asarray(other, np.int16) - np.asarray(a, np.int16)).sum() > 0
    for e in ("happy", "shocked", "angry", "sad", "sly", "worried", "smug"):
        assert illus.sprite(fig, "du", 0.3, e).size == (180, 300)


def test_story_style_e_frame_tracker_and_line_changes():
    import numpy as np
    from fcm.story.render import StoryRenderer
    fig = {"hair": "hat", "top": "suit", "top_c": "#6E737B", "top2": "#7A1F2B"}
    plan = {"fps": 30, "w": 1080, "h": 1920, "duration": 2.0, "pov": {}, "caption_y": 0.63, "style": "E",
            "caption_upper": True,
            "characters": {"n": {"color": "#FFFFFF", "narrator": True}, "f": {"figure": fig}},
            "tracker": {"x": 40, "y": 200, "w": 360, "steps": [{"at": 0.5, "amount": "1.000 €"},
                                                              {"at": 1.0, "amount": "40.000 €", "add": "DEN WAGEN"}]},
            "shots": [{"set": "parking", "start": 0, "end": 2, "camera": "push", "cast": [{"id": "f", "prop": "case"}],
                       "lines": [{"who": "n", "lip": "f", "start": 0.1, "end": 1.9, "talk": "1" * 60, "expr": {},
                                  "keywords": ["Euro."], "change": {"f": {"pose": {"r": "offer"}, "prop": "cash"}},
                                  "chunks": [{"text": "Tausend Euro.", "start": 0.1, "end": 1.9,
                                              "words": [["Tausend", 0.1, 0.6], ["Euro.", 0.6, 1.9]]}]}]}]}
    r = StoryRenderer(plan)
    f0, f1 = r.frame(0.3), r.frame(1.2)
    assert f0.shape == (1920, 1080, 3)
    box = (slice(220, 420), slice(60, 380))                     # Tracker-Ecke: erst leer, dann Kassenbon (hell)
    assert f1[box].mean() > f0[box].mean() + 40
    assert r.talking(plan["shots"][0], "f", 0.5)                # Lippen der zitierten Figur bewegen sich


def test_story_check_scores_loop_format_without_poll():
    """Schleifen-Folge (kein Umfrage-Bild): letzte Zeile = Anfang der ersten + Kommentar-Frage zählt als Dilemma."""
    from fcm.story.check import analyze_story
    line = lambda t: {"who": "ich", "text": t, "emotion": "sly"}
    story = {"title": "POV: In dieser Stadt sagt jeder dasselbe – außer dir", "part": 1, "loop": True,
             "comment_prompt": "Welchen Satz sagt bei euch JEDER? 😅",
             "shots": [{"camera": "push", "lines": [line("In dieser Stadt sagt jeder dasselbe … außer–")]},
                       {"camera": "push", "lines": [line("Mahlzeit!")]},
                       {"camera": "push", "lines": [line("In dieser Stadt sagt jeder dasselbe … außer–")]}]}
    assert analyze_story(story)["points"]["dilemma"] == 15
    story["shots"][-1]["lines"][0]["text"] = "Tschüss!"
    assert analyze_story(story)["points"]["dilemma"] == 5


def test_blocky_face_lands_on_head_quad():
    """Stil R: das 2D-Gesicht wird perspektivisch genau in das Kopf-Viereck gelegt (ohne Blender testbar)."""
    from PIL import Image
    from fcm.story import blocky
    body = Image.new("RGBA", (400, 400), (0, 0, 0, 0))
    quad = [[100, 120], [300, 110], [300, 260], [100, 270]]
    out = blocky.apply_face(body, quad, {"hair_c": "#3A2A20"}, "shocked", True, False)
    a = out.getchannel("A")
    assert a.getbbox() is not None
    l, t, r, b = a.getbbox()
    assert l >= 95 and r <= 305 and t >= 105 and b <= 275
    assert blocky._variant({"r": "wave"}, 4, False, None)["name"] == "front_down-wave_1_none"


def test_blocky_traum_sets_ringing_swap_and_sleeper(monkeypatch, tmp_path):
    """Stil R: Wecker klingelt mitten im Shot (klingelt_ab) und das Traumbett bekommt den Look der Hauptfigur."""
    from PIL import Image
    from fcm.story import blocky
    assert blocky.ringing_args({"uhr": "7:00", "klingelt_ab": 1.1, "seed": 0}) == {"uhr": "7:00", "seed": 0,
                                                                                   "klingelt": True}
    jobs = []

    def fake_run(job):
        jobs.append(job)
        Image.new("RGBA", tuple(job["res"]), (10, 20, 30, 255)).save(job["out"])

    monkeypatch.setattr(blocky, "_run", fake_run)
    monkeypatch.setattr(blocky, "CACHE", tmp_path)
    monkeypatch.setattr(blocky, "ensure_variants", lambda fig, vs: None)
    fig = {"skin": "#EDC09A", "hair": "short", "top_c": "#3F7FD0"}
    plan = {"characters": {"ich": {"figure": fig}},
            "shots": [{"set": "traumstrasse", "set_args": {"uhr": "7:00", "klingelt_ab": 1.0}, "cast": []},
                      {"set": "traumbett", "set_args": {"hand": True}, "cast": []}]}
    blocky.prepare(plan, sets=True)
    names = [(j["name"], bool(j.get("klingelt"))) for j in jobs]
    assert ("traumstrasse", False) in names and ("traumstrasse", True) in names
    bett = [j for j in jobs if j["name"] == "traumbett"][0]
    assert bett["fig"] == fig and bett["hand"] is True and Path(bett["face_png"]).exists()
    # Alte Kulissen behalten ihren Cache-Schlüssel (keine Extra-Parameter → kein Neu-Rendern)
    blocky.street(seed=0)
    assert any(j["name"] == "street" for j in jobs)
