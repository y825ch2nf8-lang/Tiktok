"""Analyse-Dashboard: statische HTML-Datei (keine Server, keine CDN) aus der SQLite-Datenbank.

KPIs (Views, Zuschauerbindung, Shares, neue Follower), Views-Verlauf, Performance-Score pro Video,
Merkmals-Effekte aus dem Lernprozess, Empfehlungen + nächstes Experiment, vollständige Tabelle.
"""
from __future__ import annotations

import datetime as dt
import html
import json
from pathlib import Path
from typing import Any, Dict, List

from ..config import Cfg, resolve
from ..learning.optimizer import LABELS, learn, performance_table
from .store import Store

CSS = """
.viz-root{color-scheme:light;--surface-0:#f6f6f4;--surface-1:#ffffff;--text-primary:#191919;--text-secondary:#666666;
--grid:#e6e6e6;--series-1:#257de0;--series-2:#f47230;--border:#e2e2e2;font-family:Inter,system-ui,sans-serif}
@media (prefers-color-scheme:dark){:root:where(:not([data-theme="light"])) .viz-root{color-scheme:dark;--surface-0:#111111;
--surface-1:#191919;--text-primary:#efefef;--text-secondary:#9c9c9c;--grid:#2c2c2c;--series-1:#338ced;--series-2:#e76624;--border:#2a2a2a}}
:root[data-theme="dark"] .viz-root{color-scheme:dark;--surface-0:#111111;--surface-1:#191919;--text-primary:#efefef;
--text-secondary:#9c9c9c;--grid:#2c2c2c;--series-1:#338ced;--series-2:#e76624;--border:#2a2a2a}
body{margin:0}.viz-root{background:var(--surface-0);color:var(--text-primary);min-height:100vh;padding:24px;box-sizing:border-box}
h1{font-size:22px;margin:0 0 4px}h2{font-size:15px;margin:0 0 12px}.sub{color:var(--text-secondary);font-size:13px}
.grid{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));margin:18px 0}
.card{background:var(--surface-1);border:1px solid var(--border);border-radius:12px;padding:16px}
.kpi .v{font-size:28px;font-weight:700;margin-top:6px}.kpi .l{color:var(--text-secondary);font-size:13px}
.two{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));margin-bottom:16px}
svg text{fill:var(--text-secondary);font-size:11px}.lbl{fill:var(--text-primary)!important}
table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:right;padding:6px 8px;border-bottom:1px solid var(--border)}
th:first-child,td:first-child{text-align:left}th{color:var(--text-secondary);font-weight:600}
.badge{display:inline-block;background:var(--series-2);color:#fff;border-radius:6px;padding:2px 8px;font-size:12px;margin-left:8px}
ul{margin:0;padding-left:18px}li{margin:4px 0}#tip{position:fixed;pointer-events:none;background:var(--surface-1);
border:1px solid var(--border);border-radius:8px;padding:6px 10px;font-size:12px;display:none;box-shadow:0 4px 14px rgba(0,0,0,.15)}
.hit{fill:transparent;cursor:default}.toggle{float:right;border:1px solid var(--border);background:var(--surface-1);
color:var(--text-primary);border-radius:8px;padding:4px 10px;cursor:pointer}
"""
JS = """
const tip=document.getElementById('tip');
document.querySelectorAll('[data-tip]').forEach(el=>{
 el.addEventListener('mousemove',e=>{tip.innerHTML=el.dataset.tip;tip.style.display='block';
  tip.style.left=(e.clientX+14)+'px';tip.style.top=(e.clientY+14)+'px'});
 el.addEventListener('mouseleave',()=>tip.style.display='none');});
document.getElementById('theme').onclick=()=>{const r=document.documentElement;
 r.dataset.theme=(r.dataset.theme==='dark'||(!r.dataset.theme&&matchMedia('(prefers-color-scheme:dark)').matches))?'light':'dark'};
"""


def _e(s: Any) -> str:
    return html.escape(str(s))


def _fmt(n: float | None, pct: bool = False) -> str:
    if n is None:
        return "–"
    if pct:
        return f"{n:.1f} %".replace(".", ",")
    return f"{int(round(n)):,}".replace(",", ".")


def line_chart(points: List[Dict[str, Any]], w: int = 560, h: int = 220) -> str:
    if len(points) < 2:
        return "<p class='sub'>Mindestens 2 Videos mit Daten nötig.</p>"
    L, R, T, B = 52, 14, 12, 28
    ys = [p["y"] for p in points]
    ymax = max(ys) * 1.1 or 1
    x = lambda i: L + (w - L - R) * i / (len(points) - 1)
    y = lambda v: T + (h - T - B) * (1 - v / ymax)
    out = [f"<svg viewBox='0 0 {w} {h}' width='100%' role='img' aria-label='Views pro Video im Zeitverlauf'>"]
    for k in range(5):
        v = ymax * k / 4
        out.append(f"<line x1='{L}' x2='{w - R}' y1='{y(v):.1f}' y2='{y(v):.1f}' stroke='var(--grid)'/>"
                   f"<text x='{L - 6}' y='{y(v) + 4:.1f}' text-anchor='end'>{_fmt(v)}</text>")
    pts = " ".join(f"{x(i):.1f},{y(p['y']):.1f}" for i, p in enumerate(points))
    out.append(f"<polyline points='{pts}' fill='none' stroke='var(--series-1)' stroke-width='2' stroke-linejoin='round'/>")
    for i, p in enumerate(points):
        out.append(f"<circle cx='{x(i):.1f}' cy='{y(p['y']):.1f}' r='4' fill='var(--series-1)' stroke='var(--surface-1)' stroke-width='2'/>")
        out.append(f"<rect class='hit' x='{x(i) - 12:.1f}' y='{T}' width='24' height='{h - T - B}' "
                   f"data-tip='<b>{_e(p['label'])}</b><br>{_fmt(p['y'])} Views'/>")
    for i in (0, len(points) - 1):
        out.append(f"<text x='{x(i):.1f}' y='{h - 8}' text-anchor='{'start' if i == 0 else 'end'}'>{_e(points[i]['date'])}</text>")
    out.append("</svg>")
    return "".join(out)


def hbar_chart(rows: List[Dict[str, Any]], key: str, fmt, w: int = 560, signed: bool = False) -> str:
    if not rows:
        return "<p class='sub'>Noch keine Daten.</p>"
    bh, gap, L, R = 20, 8, 190, 60
    h = len(rows) * (bh + gap) + 10
    vals = [r[key] for r in rows]
    vmax = max(abs(v) for v in vals) or 1
    zero = L + ((w - L - R) / 2 if signed else 0)
    span = (w - L - R) / (2 if signed else 1)
    out = [f"<svg viewBox='0 0 {w} {h}' width='100%' role='img'>"]
    if signed:
        out.append(f"<line x1='{zero}' x2='{zero}' y1='0' y2='{h}' stroke='var(--grid)'/>")
    for i, r in enumerate(rows):
        v = r[key]
        y0 = 5 + i * (bh + gap)
        bw = max(2, abs(v) / vmax * span)
        x0 = zero if v >= 0 else zero - bw
        col = "var(--series-1)" if v >= 0 else "var(--series-2)"
        label = r["label"] if len(r["label"]) <= 30 else r["label"][:29] + "…"
        out.append(f"<text class='lbl' x='{L - 8}' y='{y0 + 14}' text-anchor='end'>{_e(label)}</text>")
        out.append(f"<rect x='{x0:.1f}' y='{y0}' width='{bw:.1f}' height='{bh}' rx='4' fill='{col}' "
                   f"data-tip='<b>{_e(r['label'])}</b><br>{_e(fmt(v))}{_e(r.get('extra', ''))}'/>")
        tx = (x0 + bw + 6) if v >= 0 else (zero + 6)   # negative Werte rechts der Nulllinie -> keine Kollision
        out.append(f"<text x='{tx:.1f}' y='{y0 + 14}'>{_e(fmt(v))}</text>")
    out.append("</svg>")
    return "".join(out)


def build_dashboard(store: Store, cfg: Cfg, out: Path | None = None) -> Path:
    playbook = learn(store, cfg)
    rows = performance_table(store, cfg)
    vids = store.videos()
    demo = any(r.get("demo") for r in rows)
    total_views = sum(r["views"] for r in rows)
    rets = [(r["retention"], r["views"]) for r in rows if r["retention"] is not None]
    avg_ret = sum(a * b for a, b in rets) / (sum(b for _, b in rets) or 1) if rets else None
    kpis = [("Views gesamt", _fmt(total_views)), ("Ø Zuschauerbindung", _fmt(avg_ret, True)),
            ("Shares", _fmt(sum(r["shares"] for r in rows))), ("Neue Follower", _fmt(sum(r["follows"] for r in rows))),
            ("Videos produziert", str(len(vids))), ("Videos mit Daten", str(len(rows)))]

    def _date(r):
        return (r["posted_at"] or r["created"] or "")[:10]
    timeline = sorted(rows, key=_date)
    pts = [{"y": r["views"], "label": r["title"], "date": _date(r)} for r in timeline]
    scored = sorted([r for r in rows if r["score"] is not None], key=lambda r: -r["score"])[:15]
    score_rows = [{"label": r["title"], "score": r["score"],
                   "extra": f" · Bindung {_fmt(r['retention'], True)} · {_fmt(r['views'])} Views"} for r in scored]
    eff_rows = []
    for f, vals in playbook.get("effects", {}).items():
        for v, e in vals.items():
            if e["n"] >= 2:
                eff_rows.append({"label": f"{LABELS.get(f, f)}: {v}", "lift": e["lift"], "extra": f" · n={e['n']}"})
    eff_rows.sort(key=lambda r: -r["lift"])
    eff_rows = eff_rows[:8] + [r for r in eff_rows[8:] if r["lift"] < -3][-4:]

    table = ["<table><thead><tr><th>Video</th><th>Kategorie</th><th>Views</th><th>Bindung</th><th>Shares</th>"
             "<th>Follower</th><th>Viral-Prognose</th><th>Score</th></tr></thead><tbody>"]
    for r in sorted(rows, key=lambda r: -(r["score"] or 0)):
        table.append(f"<tr><td>{_e(r['title'])}</td><td>{_e(r['category'])}</td><td>{_fmt(r['views'])}</td>"
                     f"<td>{_fmt(r['retention'], True)}</td><td>{_fmt(r['shares'])}</td><td>{_fmt(r['follows'])}</td>"
                     f"<td>{_fmt(r['virality'])}</td><td><b>{_fmt(r['score'])}</b></td></tr>")
    table.append("</tbody></table>")

    exp = playbook.get("next_experiment", {})
    exp_html = "".join(f"<li>{_e(LABELS.get(k, k))}: <b>{_e(v)}</b></li>" for k, v in exp.items()
                       if k in LABELS)
    rec_html = "".join(f"<li>{_e(i)}</li>" for i in playbook.get("insights", [])) or "<li>Noch keine Erkenntnisse.</li>"
    hours = ", ".join(f"{h}:00" for h in playbook.get("best_post_hours", [])) or "– (posted_at im Import angeben)"

    doc = f"""<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Content Machine – Dashboard</title><style>{CSS}</style></head><body><div class="viz-root">
<button class="toggle" id="theme">Hell/Dunkel</button>
<h1>{_e(cfg.channel.name)} – Performance{'<span class="badge">DEMO-DATEN (simuliert)</span>' if demo else ''}</h1>
<div class="sub">Stand {dt.datetime.now():%d.%m.%Y %H:%M} · Score = Perzentil-Rang aus Bindung, Share-Rate, Follow-Rate, Views</div>
<div class="grid">{''.join(f'<div class="card kpi"><div class="l">{l}</div><div class="v">{v}</div></div>' for l, v in kpis)}</div>
<div class="two"><div class="card"><h2>Views pro Video (nach Veröffentlichung)</h2>{line_chart(pts)}</div>
<div class="card"><h2>Performance-Score (0–100)</h2>{hbar_chart(score_rows, 'score', lambda v: f'{v:.0f}')}</div></div>
<div class="two"><div class="card"><h2>Was wirkt? Effekt auf den Score (Punkte ggü. Schnitt)</h2>
{hbar_chart(eff_rows, 'lift', lambda v: f'{v:+.1f}', signed=True)}</div>
<div class="card"><h2>Erkenntnisse</h2><ul>{rec_html}</ul><h2 style="margin-top:16px">Nächstes Video ({_e(exp.get('mode', ''))})</h2>
<ul>{exp_html}</ul><p class="sub">Beste Posting-Zeiten: {_e(hours)}</p></div></div>
<div class="card"><h2>Alle Videos</h2>{''.join(table)}</div>
<div id="tip"></div></div><script>{JS}</script></body></html>"""
    out = out or resolve(f"{cfg.export.output_dir}/dashboard.html")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(doc, encoding="utf-8")
    return out
