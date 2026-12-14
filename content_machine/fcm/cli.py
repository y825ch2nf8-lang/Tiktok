"""Kommandozeile:  python -m fcm <befehl> --help"""
from __future__ import annotations

import argparse
import datetime as dt
import importlib
import json
import random
import shutil
import sys
from pathlib import Path

from .config import load_config, resolve
from .util import FcmError, log, read_json, setup_logging


def cmd_doctor(cfg, args) -> int:
    ok = True
    print("Faceless Content Machine – Systemcheck\n")
    for b in ("ffmpeg", "ffprobe"):
        found = shutil.which(b)
        print(f"  {'OK ' if found else 'FEHLT'}  {b}")
        ok &= bool(found)
    for mod, why in [("numpy", "Pflicht"), ("PIL", "Pflicht (Pillow)"), ("yaml", "Pflicht (PyYAML)"),
                     ("requests", "Pflicht"), ("edge_tts", "Stimme edge (gratis, online)"),
                     ("piper", "Stimme piper (offline)"), ("earshot", "realistische Soundeffekte (lokal, MIT)")]:
        try:
            importlib.import_module(mod)
            print(f"  OK     {mod:10s} {why}")
        except ImportError:
            print(f"  {'FEHLT' if why.startswith('Pflicht') else 'optional'}  {mod:10s} {why}")
            ok &= not why.startswith("Pflicht")
    from .agents.voice import PROVIDERS
    avail = [n for n, c in PROVIDERS.items() if c(cfg).available()]
    print(f"\n  Stimmen verfügbar: {', '.join(avail) or 'KEINE'}")
    print(f"  Bezahlte Dienste erlaubt: {cfg.safety.allow_paid_services}  ·  Veröffentlichen: nie automatisch")
    from .config import secret
    for k, why in [("YOUTUBE_API_KEY", "Trends YouTube (gratis)"), ("ANTHROPIC_API_KEY", "LLM-Skripte (kostenpflichtig)"),
                   ("YT_ANALYTICS_TOKEN", "YouTube-Analytics-Import")]:
        print(f"  {'gesetzt' if secret(k) else '—      '}  {k:20s} {why}")
    return 0 if ok and avail else 1


def cmd_trends(cfg, args) -> int:
    from .learning.optimizer import load_playbook
    from .research.trends import run_research
    out = run_research(cfg, args.sources.split(",") if args.sources else None, load_playbook())
    data = read_json(out)
    print(f"\nTop-Ideen ({out.name}):")
    for i, it in enumerate([x for x in data["ideas"] if not x["sensitive"]][: args.top], 1):
        print(f"{i:2d}. [{it['score']:5.1f}] {it['category']:<12s} {it['title'][:70]}  ({'+'.join(it['sources'])})")
        print(f"       Winkel: {it['angle']}")
    if data["errors"]:
        print("\nÜbersprungene Quellen:", ", ".join(data["errors"]))
    return 0


def cmd_produce(cfg, args) -> int:
    from .pipeline import Pipeline
    if args.theme:
        cfg["visuals"]["theme"] = args.theme
    facts = None
    if args.facts:
        facts = [l.strip("-• \t") for l in Path(args.facts).read_text(encoding="utf-8").splitlines() if l.strip()]
    if args.fast:
        cfg["render"]["preset"] = "veryfast"
    p = Pipeline(cfg)
    p.produce(idea=args.idea or "", script_path=Path(args.script) if args.script else None, facts=facts,
              voice_pref=args.voice, learn=not args.no_learning, seed=args.seed, keep_work=args.keep_work)
    return 0


def cmd_queue(cfg, args) -> int:
    """Alle Skripte in data/queue/*.json produzieren (von Agenten oder n8n abgelegt)."""
    from .pipeline import Pipeline
    q = resolve("data/queue")
    done = q / "done"
    done.mkdir(parents=True, exist_ok=True)
    files = sorted(q.glob("*.json"))[: args.max]
    if not files:
        print("Warteschlange leer (data/queue/*.json)")
        return 0
    fails = 0
    for f in files:
        try:
            Pipeline(load_config(args.config)).produce(script_path=f, seed=args.seed)
            f.rename(done / f.name)
        except Exception as exc:
            fails += 1
            log.error("%s: %s", f.name, exc)
            f.rename(q / (f.stem + ".failed"))
    return 1 if fails else 0


def cmd_analyze(cfg, args) -> int:
    from .agents.scriptwriter import load_script, validate
    from .agents.virality import analyze
    s = load_script(Path(args.script))
    errs = validate(s, cfg)
    rep = analyze(s, cfg)
    print(json.dumps({"valid": not errs, "errors": errs, **rep.__dict__}, ensure_ascii=False, indent=2))
    return 0 if not errs else 1


def cmd_import(cfg, args) -> int:
    from .analytics.importers import import_csv, import_youtube_analytics
    from .analytics.store import Store
    st = Store()
    res = import_youtube_analytics(st) if args.youtube_api else import_csv(st, Path(args.file), args.platform)
    print(res)
    return 0


def cmd_learn(cfg, args) -> int:
    from .analytics.store import Store
    from .learning.optimizer import learn
    pb = learn(Store(), cfg)
    print("\n".join(["Erkenntnisse:"] + [f"  - {i}" for i in pb["insights"]]))
    print("Empfehlungen:", pb["recommendations"] or "–")
    print("Nächstes Experiment:", pb["next_experiment"])
    return 0


def cmd_dashboard(cfg, args) -> int:
    from .analytics.dashboard import build_dashboard
    from .analytics.store import Store
    out = build_dashboard(Store(), cfg)
    print(f"Dashboard: {out}")
    if args.serve:
        import functools
        import http.server
        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(out.parent))
        print(f"http://127.0.0.1:{args.port}/{out.name}  (Strg+C beendet)")
        http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler).serve_forever()
    return 0


def cmd_demo_data(cfg, args) -> int:
    """Simulierte Videos + Kennzahlen zum Testen von Dashboard und Lernprozess (klar als DEMO markiert)."""
    from .analytics.store import Store
    from .learning.optimizer import ARMS, duration_bucket, pacing
    st = Store()
    if args.clear:
        print(f"{st.delete_demo()} Demo-Videos gelöscht")
        return 0
    rnd = random.Random(args.seed)
    cats = list(cfg.channel.categories)
    # eingebaute "Wahrheit", damit man sieht, dass der Lernprozess sie wiederfindet
    true_bonus = {"question": 6, "shock": 10, "number": 3, "myth": 8, "you": 4, "story": -2,
                  "Psychologie": 12, "Geld": 8, "Geschichte": -6, "<25s": -4, "25-35s": 8, "35-45s": 4, "45s+": -10}
    base = dt.datetime.now() - dt.timedelta(days=args.count * 2)
    for k in range(args.count):
        hs, cat = rnd.choice(ARMS["hook_style"]), rnd.choice(cats)
        dur = rnd.uniform(20, 55)
        sc = rnd.randint(7, 16)
        feats = {"hook_style": hs, "category": cat, "duration_bucket": duration_bucket(dur), "pacing": pacing(sc, dur),
                 "music_mood": rnd.choice(ARMS["music_mood"]), "voice": rnd.choice(["edge", "piper"]),
                 "theme": rnd.choice(ARMS["theme"])}
        q = 50 + sum(true_bonus.get(v, 0) for v in feats.values()) + rnd.gauss(0, 8)
        vir = max(30, min(98, 60 + (q - 50) * 0.5 + rnd.gauss(0, 8)))
        vid = f"demo_{k:03d}"
        posted = base + dt.timedelta(days=2 * k, hours=rnd.choice([7, 12, 17, 18, 19, 20, 21]) - base.hour)
        st.add_video(vid, created=posted.isoformat(timespec="seconds"), title=f"Demo {k + 1}: {cat} ({hs})",
                     topic="demo", category=cat, hook_style=hs, duration=dur, virality=round(vir, 1), features=feats, demo=1)
        views = int(max(200, 10 ** (3 + (q - 30) / 30 + rnd.gauss(0, 0.25))))
        ret = max(15, min(95, 30 + (q - 50) * 0.6 + rnd.gauss(0, 5)))
        st.add_metrics(vid, "tiktok", dt.datetime.now().isoformat(timespec="seconds"), source="demo",
                       posted_at=posted.isoformat(timespec="seconds"), views=views, likes=int(views * rnd.uniform(.03, .09)),
                       comments=int(views * rnd.uniform(.002, .01)), shares=int(views * max(0.001, (q - 30) / 3000)),
                       saves=int(views * .01), follows=int(views * max(0.0005, (q - 35) / 6000)),
                       avg_watch_pct=round(ret, 1))
    print(f"{args.count} Demo-Videos angelegt (als DEMO markiert, löschen mit: python -m fcm demo-data --clear)")
    return 0


def cmd_story(cfg, args) -> int:
    from .story.produce import produce
    info = produce(Path(args.story), cfg, fast=args.fast, prefer_voice=args.voice, keep_work=args.keep_work)
    print(f"\nFertig: {info['video']}  ({info['duration']} s, Stimmen: {', '.join(info['voices'])}, SFX: {info['sfx']})")
    print("Caption: caption.txt im selben Ordner. Nichts wurde veröffentlicht.")
    return 0


def cmd_run(cfg, args) -> int:
    """MASTER-AGENT: kompletter Workflow (Trends → … → Lernen) für einen oder alle Accounts."""
    from .orchestra.master import run_accounts
    states = run_accounts(args.account, args.count, fast=args.fast, approve_posting=args.approve_posting)
    bad = 0
    for st in states:
        if st.get("status") == "error":
            print(f"\n[{st['account']}] FEHLER: {st['error']}")
            bad += 1
            continue
        print(f"\n[{st['account']}] Lauf {st['run_id']}: {st['status']}")
        for v in st["videos"]:
            print(f"  - {v['idea'].get('title')}: {v['status']} {v.get('video', '')}")
        print(f"  Bericht: data/accounts/{st['account']}/runs/{st['run_id']}/report.md")
        if not st.get("verification", {}).get("complete"):
            print("  OFFEN:", ", ".join(st.get("verification", {}).get("open", [])))
    print("\nVeröffentlicht wird nur mit posting.mode=tiktok_api + safety.allow_publish + Token + --approve-posting.")
    return 1 if bad else 0


def cmd_accounts(cfg, args) -> int:
    from .accounts import list_accounts
    from .agents.posting import PostingAgent
    for a in list_accounts():
        gate = PostingAgent(a.cfg(cfg), a).can_publish()
        print(f"{a.id:16s} {a['format']:9s} slots={','.join(a['schedule']['slots'])} posting={a['posting']['mode']}"
              f" ({'API bereit' if gate['ok'] else 'kein Auto-Posting: ' + '; '.join(gate['reasons'])})")
    return 0


def cmd_bus(cfg, args) -> int:
    """Agenten-Kommunikation lesen/schreiben (auch für Claude-Code-Subagenten)."""
    from .orchestra.bus import Bus, Message
    bus = Bus()
    if args.action == "send":
        payload = json.loads(Path(args.payload).read_text(encoding="utf-8")) if args.payload and Path(args.payload).exists() \
            else json.loads(args.payload or "{}")
        m = bus.send(Message(args.sender, args.to, args.kind, args.subject, payload, args.run or "", args.acc or ""))
        print(f"gesendet #{m.id}")
        return 0
    if args.action == "ack":
        bus.ack(int(args.id))
        print("ok")
        return 0
    msgs = bus.inbox(args.agent, args.acc) if args.action == "inbox" else bus.query(recipient=args.agent, run_id=args.run,
                                                                                     account=args.acc, limit=args.limit)
    for m in msgs:
        print(f"#{m.id} {m.ts} [{m.account}/{m.run_id}] {m.sender} → {m.recipient} {m.kind}: {m.subject}")
        if args.verbose_payload:
            print("    " + json.dumps(m.payload, ensure_ascii=False)[:600])
    return 0


def cmd_post(cfg, args) -> int:
    from .accounts import load_account
    from .agents.posting import PostingAgent
    from .analytics.store import Store
    acc = load_account(args.account)
    pa = PostingAgent(acc.cfg(cfg), acc, Store())
    if args.refresh:
        print(pa.refresh())
    if args.publish_due:
        for r in pa.publish_due(approve=args.approve):
            print(r.get("video_id"), r.get("status"), r.get("blocked", ""), r.get("error", ""))
    for p in Store().posts(acc.id):
        print(f"#{p['id']} {p['scheduled_at']} {p['status']:18s} {p['video_id']}  {p['bundle']}")
    return 0


def cmd_qa(cfg, args) -> int:
    from .agents import qa
    d = Path(args.folder)
    video = next(d.glob("*.mp4"))
    pkg = read_json(d / "upload_package.json") if (d / "upload_package.json").exists() else {}
    text = ""
    if (d / "script.json").exists():
        text = " ".join(s["text"] for s in read_json(d / "script.json")["scenes"])
    elif (d / "story.json").exists():
        text = " ".join(l["text"] for sh in read_json(d / "story.json")["shots"] for l in sh.get("lines", []))
    if not pkg and (d / "caption.txt").exists():
        cap = (d / "caption.txt").read_text(encoding="utf-8")
        pkg = {"tiktok": {"caption": cap}}
        if (d / "info.json").exists():                      # Story-Ausgaben: Musikquelle steht in info.json
            pkg["music_source"] = read_json(d / "info.json").get("music_source", "synth")
    rep = qa.inspect(video, pkg, text, cover=d / "cover.jpg") if args.no_fix else \
        qa.check_and_fix(video, pkg, text, cover=d / "cover.jpg", out=d / "qa_report.json")
    for c in rep.checks:
        print(f"{'OK  ' if c.ok else c.severity.upper():5s} {c.name:22s} {c.detail}")
    print("FREIGEGEBEN" if rep.passed else "BLOCKIERT", rep.fixes_applied or "")
    return 0 if rep.passed else 1


def cmd_story_check(cfg, args) -> int:
    from .story.check import analyze_story, format_report
    r = analyze_story(read_json(Path(args.story)))
    print(json.dumps(r, ensure_ascii=False, indent=2) if args.json else format_report(r))
    return 0 if r["score"] >= args.min else 1


def cmd_story_sheet(cfg, args) -> int:
    from .story.sheet import check_cast, render_sheet
    path = Path(args.story)
    story = read_json(path)
    out = render_sheet(story, Path(args.out) if args.out else path.with_name(path.stem + "_figuren.png"))
    issues = check_cast(story)
    print(f"Figuren-Sheet: {out}")
    print("\n".join(["Probleme:"] + [f"  - {i}" for i in issues]) if issues else "Figuren gut unterscheidbar.")
    return 1 if issues else 0


def main(argv=None) -> int:
    p = argparse.ArgumentParser(prog="fcm", description="Faceless Content Machine")
    p.add_argument("--config", type=Path, default=None, help="zusätzliche YAML-Datei")
    p.add_argument("-v", "--verbose", action="store_true")
    sub = p.add_subparsers(dest="cmd", required=True)

    sub.add_parser("doctor", help="Abhängigkeiten prüfen")
    t = sub.add_parser("trends", help="Trend-Recherche ausführen")
    t.add_argument("--sources", help="kommagetrennt, z. B. google_trends,reddit,seeds")
    t.add_argument("--top", type=int, default=15)

    pr = sub.add_parser("produce", help="ein Video produzieren")
    pr.add_argument("--idea")
    pr.add_argument("--script", help="script.json (vom Agenten script-writer)")
    pr.add_argument("--facts", help="Textdatei mit Fakten (Offline-Modus)")
    pr.add_argument("--voice", choices=["edge", "piper", "elevenlabs", "espeak"])
    pr.add_argument("--theme", choices=["midnight", "sunset", "neon", "paper"])
    pr.add_argument("--seed", type=int)
    pr.add_argument("--no-learning", action="store_true", help="Playbook/Experimente ignorieren")
    pr.add_argument("--fast", action="store_true", help="schnelleres Encoding (Vorschau)")
    pr.add_argument("--keep-work", action="store_true")

    stp = sub.add_parser("story", help="POV-Story-Video aus story.json (Comic, mehrere Stimmen, Umfrage)")
    stp.add_argument("story", help="story.json (vom Agenten story-writer)")
    stp.add_argument("--voice", choices=["edge", "piper"])
    stp.add_argument("--fast", action="store_true")
    stp.add_argument("--keep-work", action="store_true")

    rn = sub.add_parser("run", help="MASTER: kompletter Workflow für Account(s)")
    rn.add_argument("--account", nargs="+", default=["all"], help="Account-IDs oder all")
    rn.add_argument("--count", type=int, help="Videos pro Account (Standard: production.videos_per_run)")
    rn.add_argument("--fast", action="store_true")
    rn.add_argument("--approve-posting", action="store_true", help="Freigabe für API-Posting in diesem Lauf")

    sub.add_parser("accounts", help="Accounts und Posting-Berechtigung anzeigen")

    bs = sub.add_parser("bus", help="Agenten-Nachrichten (list|inbox|send|ack)")
    bs.add_argument("action", choices=["list", "inbox", "send", "ack"])
    bs.add_argument("--agent", help="Empfänger (für list/inbox)")
    bs.add_argument("--acc")
    bs.add_argument("--run")
    bs.add_argument("--limit", type=int, default=50)
    bs.add_argument("--sender", default="claude")
    bs.add_argument("--to", default="master")
    bs.add_argument("--kind", default="result")
    bs.add_argument("--subject", default="")
    bs.add_argument("--payload", help="JSON-Text oder Pfad zu JSON-Datei")
    bs.add_argument("--id")
    bs.add_argument("-p", "--verbose-payload", action="store_true")

    po = sub.add_parser("post", help="Posting-Register, fällige Posts (nur mit --approve)")
    po.add_argument("--account", required=True)
    po.add_argument("--publish-due", action="store_true")
    po.add_argument("--approve", action="store_true")
    po.add_argument("--refresh", action="store_true")

    qa_p = sub.add_parser("qa", help="Qualitätskontrolle eines Video-Ordners")
    qa_p.add_argument("folder")
    qa_p.add_argument("--no-fix", action="store_true")

    sc = sub.add_parser("story-check", help="Viralitäts-Check einer story.json")
    sc.add_argument("story")
    sc.add_argument("--json", action="store_true")
    sc.add_argument("--min", type=float, default=70)

    ss = sub.add_parser("story-sheet", help="Figuren-Sheet + Unterscheidbarkeits-Check einer story.json")
    ss.add_argument("story")
    ss.add_argument("--out")

    q = sub.add_parser("queue", help="alle Skripte aus data/queue/ produzieren")
    q.add_argument("--max", type=int, default=5)
    q.add_argument("--seed", type=int)

    a = sub.add_parser("analyze", help="Viralitäts-Analyse eines Skripts")
    a.add_argument("script")

    im = sub.add_parser("import-metrics", help="Kennzahlen importieren")
    im.add_argument("file", nargs="?")
    im.add_argument("--platform", default="tiktok", choices=["tiktok", "youtube"])
    im.add_argument("--youtube-api", action="store_true")

    sub.add_parser("learn", help="Playbook aus Performance-Daten neu berechnen")
    d = sub.add_parser("dashboard", help="Analyse-Dashboard erzeugen")
    d.add_argument("--serve", action="store_true")
    d.add_argument("--port", type=int, default=8765)
    dd = sub.add_parser("demo-data", help="simulierte Testdaten anlegen/löschen")
    dd.add_argument("--count", type=int, default=24)
    dd.add_argument("--seed", type=int, default=7)
    dd.add_argument("--clear", action="store_true")

    args = p.parse_args(argv)
    setup_logging(args.verbose)
    cfg = load_config(args.config)
    fn = {"doctor": cmd_doctor, "trends": cmd_trends, "produce": cmd_produce, "queue": cmd_queue,
          "analyze": cmd_analyze, "import-metrics": cmd_import, "learn": cmd_learn, "dashboard": cmd_dashboard,
          "demo-data": cmd_demo_data, "story": cmd_story, "run": cmd_run, "accounts": cmd_accounts, "bus": cmd_bus,
          "post": cmd_post, "qa": cmd_qa, "story-check": cmd_story_check,
          "story-sheet": cmd_story_sheet}[args.cmd]
    try:
        return fn(cfg, args)
    except FcmError as exc:
        log.error(str(exc))
        return 1


if __name__ == "__main__":
    sys.exit(main())
