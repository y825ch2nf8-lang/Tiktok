"""Trend-Gedächtnis: das gemeinsame, wachsende Trendwissen aller Agenten.

Speicher: data/trends/wissen.json (Quelle der Wahrheit) → docs/TREND_WISSEN.md (lesbare Fassung, wird erzeugt).
Jede Erkenntnis braucht einen Beleg und eine Quelle. Nichts erfinden, keine geschätzten Zahlen.

  python tools/trend_wissen.py add --art format --erkenntnis "..." --beleg "..." --quelle referenz_vom_nutzer \
         [--konto @x] [--staerke stark|mittel|schwach] [--tage 30] [--gilt-fuer pov_storys,nightnotes]
  python tools/trend_wissen.py bestaetigen <id> --beleg "..."   # neuer Beleg, verlängert die Gültigkeit
  python tools/trend_wissen.py widerlegen <id> --beleg "..."    # ins Archiv, mit Grund
  python tools/trend_wissen.py list [--art format] [--alle]
  python tools/trend_wissen.py check      # zeigt abgelaufene Einträge (müssen geprüft werden) und das Alter des Wissens
  python tools/trend_wissen.py render     # docs/TREND_WISSEN.md neu schreiben
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STORE = ROOT / "data" / "trends" / "wissen.json"
DOC = ROOT / "docs" / "TREND_WISSEN.md"

ARTEN = {
    "format": "Formate, die gerade laufen",
    "hook": "Hooks & erste Sekunden",
    "laenge": "Länge & Tempo",
    "look": "Look & Animation",
    "serie": "Serien & Kommentar-Mechanik",
    "posting": "Posting & Verteilung",
    "sound": "Sounds & Musik",
    "hashtag": "Hashtags & Suchbegriffe",
    "warnung": "Was NICHT funktioniert / Risiken",
}
QUELLEN = {
    "eigene_daten": "eigene Kennzahlen (TikTok-Analyse des Nutzers)",
    "referenz_vom_nutzer": "vom Nutzer geschicktes Video/Konto, selbst angesehen",
    "creative_center": "TikTok Creative Center (vom Nutzer übertragen)",
    "research_api": "TikTok Research API (offiziell)",
    "websuche": "Websuche (nur Gegencheck, schwacher Beleg)",
}
STAERKEN = ("stark", "mittel", "schwach")


def today() -> dt.date:
    return dt.date.today()


def load() -> dict:
    if STORE.exists():
        return json.loads(STORE.read_text(encoding="utf-8"))
    return {"version": 1, "eintraege": [], "archiv": []}


def save(d: dict) -> None:
    STORE.parent.mkdir(parents=True, exist_ok=True)
    STORE.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    render(d)


def next_id(d: dict) -> str:
    n = max([int(e["id"][1:]) for e in d["eintraege"] + d["archiv"]] or [0]) + 1
    return f"T{n:03d}"


def expired(e: dict) -> bool:
    return dt.date.fromisoformat(e["gueltig_bis"]) < today()


def render(d: dict) -> None:
    L = ["# Trend-Gedächtnis",
         "",
         "_Automatisch erzeugt aus `data/trends/wissen.json` mit `python tools/trend_wissen.py render`. Nicht von Hand bearbeiten._",
         "",
         "**Pflicht für jeden Agenten:** Vor Ideen, Skripten, Schnitt, Captions oder Posting diese Datei lesen. "
         "Was du lernst (neue Zahlen, ein Vorbild-Video, ein Flop), mit `trend_wissen.py add` eintragen. "
         "Hält eine Erkenntnis nicht mehr, `widerlegen`. Jede Zeile braucht einen Beleg. Nichts erfinden.",
         "",
         f"Stand: {today().isoformat()} · {len(d['eintraege'])} aktive Erkenntnisse · {len(d['archiv'])} im Archiv",
         ""]
    stale = [e for e in d["eintraege"] if expired(e)]
    if stale:
        L += ["> ⚠️ **Abgelaufen, muss neu geprüft werden:** " + ", ".join(e["id"] for e in stale), ""]
    for art, titel in ARTEN.items():
        es = [e for e in d["eintraege"] if e["art"] == art]
        if not es:
            continue
        es.sort(key=lambda e: (STAERKEN.index(e["staerke"]), e["datum"]), reverse=False)
        L += [f"## {titel}", ""]
        for e in es:
            flag = " ⚠️ abgelaufen" if expired(e) else ""
            wo = f" · gilt für: {', '.join(e['gilt_fuer'])}" if e.get("gilt_fuer") else ""
            konto = f" · {e['konto']}" if e.get("konto") else ""
            L.append(f"- **{e['id']}** [{e['staerke']}]{flag} {e['erkenntnis']}")
            for b in e["belege"]:
                L.append(f"  - Beleg ({b['datum']}, {QUELLEN.get(b['quelle'], b['quelle'])}{konto}): {b['text']}")
            L.append(f"  - gültig bis {e['gueltig_bis']}{wo}")
        L.append("")
    if d["archiv"]:
        L += ["## Archiv (widerlegt oder überholt)", ""]
        for e in d["archiv"][-15:]:
            L.append(f"- ~~{e['id']} {e['erkenntnis']}~~ – {e.get('grund', '')}")
        L.append("")
    DOC.write_text("\n".join(L), encoding="utf-8")


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description="Trend-Gedächtnis der Agenten")
    sub = p.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("add")
    a.add_argument("--art", required=True, choices=list(ARTEN))
    a.add_argument("--erkenntnis", required=True)
    a.add_argument("--beleg", required=True)
    a.add_argument("--quelle", required=True, choices=list(QUELLEN))
    a.add_argument("--konto")
    a.add_argument("--staerke", default="mittel", choices=STAERKEN)
    a.add_argument("--tage", type=int, default=30, help="wie lange die Erkenntnis ohne neuen Beleg gilt")
    a.add_argument("--gilt-fuer", default="", help="kommagetrennt: pov_storys,kurz_erklaert,nightnotes")
    a.add_argument("--datum", help="Datum des Belegs (Standard: heute)")
    for name in ("bestaetigen", "widerlegen"):
        s = sub.add_parser(name)
        s.add_argument("id")
        s.add_argument("--beleg", required=True)
        s.add_argument("--quelle", default="eigene_daten", choices=list(QUELLEN))
        s.add_argument("--tage", type=int, default=30)
    li = sub.add_parser("list")
    li.add_argument("--art", choices=list(ARTEN))
    li.add_argument("--alle", action="store_true")
    sub.add_parser("check")
    sub.add_parser("render")
    args = p.parse_args(argv)
    d = load()

    if args.cmd == "add":
        datum = args.datum or today().isoformat()
        e = {"id": next_id(d), "datum": datum, "art": args.art, "erkenntnis": args.erkenntnis.strip(),
             "staerke": args.staerke, "konto": args.konto,
             "gilt_fuer": [x for x in args.gilt_fuer.split(",") if x],
             "gueltig_bis": (dt.date.fromisoformat(datum) + dt.timedelta(days=args.tage)).isoformat(),
             "belege": [{"datum": datum, "quelle": args.quelle, "text": args.beleg.strip()}]}
        d["eintraege"].append(e)
        save(d)
        print(f"{e['id']} gespeichert")
    elif args.cmd in ("bestaetigen", "widerlegen"):
        e = next((x for x in d["eintraege"] if x["id"] == args.id), None)
        if not e:
            print(f"{args.id} nicht gefunden", file=sys.stderr)
            return 1
        b = {"datum": today().isoformat(), "quelle": args.quelle, "text": args.beleg.strip()}
        if args.cmd == "bestaetigen":
            e["belege"].append(b)
            e["gueltig_bis"] = (today() + dt.timedelta(days=args.tage)).isoformat()
            if len(e["belege"]) >= 3 and e["staerke"] == "mittel":
                e["staerke"] = "stark"
        else:
            d["eintraege"].remove(e)
            e["grund"] = f"{b['datum']}: {b['text']}"
            d["archiv"].append(e)
        save(d)
        print(f"{args.id} {args.cmd}")
    elif args.cmd == "list":
        for e in d["eintraege"]:
            if (args.art and e["art"] != args.art) or (expired(e) and not args.alle):
                continue
            print(f"{e['id']} [{e['art']}/{e['staerke']}] {e['erkenntnis']}")
    elif args.cmd == "check":
        stale = [e for e in d["eintraege"] if expired(e)]
        newest = max([b["datum"] for e in d["eintraege"] for b in e["belege"]] or ["–"])
        print(f"{len(d['eintraege'])} aktiv, {len(stale)} abgelaufen, neuester Beleg: {newest}")
        for e in stale:
            print(f"  prüfen: {e['id']} {e['erkenntnis']}")
        return 2 if stale else 0
    elif args.cmd == "render":
        render(d)
        print(DOC)
    return 0


if __name__ == "__main__":
    sys.exit(main())
