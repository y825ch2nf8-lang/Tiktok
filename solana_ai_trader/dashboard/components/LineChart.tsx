"use client";
// Linien-Diagramm als SVG: 2px-Linien, Haarlinien-Raster, Fadenkreuz mit Tooltip (Maus + Pfeiltasten),
// gestrichelte Referenzlinien mit Name und Wert, Endwert an der Linie, Tabellenansicht zum Aufklappen.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

export interface Pt {
  x: number; // Zeit in ms
  y: number;
}

export interface Series {
  name: string;
  points: Pt[];
}

export interface RefLine {
  y: number;
  label: string;
}

interface Props {
  series: Series[];
  yFormat: (v: number) => string;
  xFormat: (v: number) => string;
  xTick?: (v: number) => string;
  refLines?: RefLine[];
  height?: number;
  ariaLabel: string;
  emptyText?: string;
}

const M = { top: 14, bottom: 26 };
const CHAR_PX = 6.8; // grobe Breite einer Ziffer bei 11–12 px Schrift

function textWidth(s: string): number {
  return s.length * CHAR_PX;
}

function niceStep(span: number, count: number): number {
  const raw = span / Math.max(1, count);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = norm >= 5 ? 10 : norm >= 2 ? 5 : norm >= 1 ? 2 : 1;
  return step * mag;
}

function niceTicks(min: number, max: number, count = 4): number[] {
  if (!(max > min)) return [min];
  const step = niceStep(max - min, count);
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

function nearest(points: Pt[], x: number): number {
  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((points[mid]?.x ?? 0) < x) lo = mid;
    else hi = mid;
  }
  const a = points[lo];
  const b = points[hi];
  if (!a || !b) return lo;
  return Math.abs(a.x - x) <= Math.abs(b.x - x) ? lo : hi;
}

export function LineChart({ series, yFormat, xFormat, xTick, refLines = [], height = 240, ariaLabel, emptyText }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);

  const clean = useMemo(
    () => series.map((s) => ({ ...s, points: s.points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)) })),
    [series],
  );
  const base = clean[0]?.points ?? [];
  const hasData = clean.reduce((n, s) => n + s.points.length, 0) >= 2;

  // Breite messen; das gemessene Element wechselt, wenn erstmals Daten da sind → hasData als Abhängigkeit.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) setWidth(Math.round(w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasData]);

  const geo = useMemo(() => {
    const all = clean.flatMap((s) => s.points);
    if (all.length < 2) return null;
    const xs = all.map((p) => p.x);
    const ys = all.map((p) => p.y).concat(refLines.map((r) => r.y));
    let y0 = Math.min(...ys);
    let y1 = Math.max(...ys);
    if (y1 - y0 < Math.abs(y1) * 1e-6 || y1 === y0) {
      const pad = Math.abs(y1) * 0.01 || 1;
      y0 -= pad;
      y1 += pad;
    }
    const padY = (y1 - y0) * 0.08;
    y0 -= padY;
    y1 += padY;
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs) > x0 ? Math.max(...xs) : x0 + 1;
    const yTicks = niceTicks(y0, y1, 4);
    // Ränder nach den längsten Beschriftungen, damit nichts abgeschnitten wird
    const left = Math.max(40, Math.max(...yTicks.map((t) => textWidth(yFormat(t)))) + 14);
    const ends = clean.map((s) => s.points[s.points.length - 1]).filter((p): p is Pt => !!p);
    const right = Math.max(24, Math.max(0, ...ends.map((p) => textWidth(yFormat(p.y)))) + 16);
    const pw = Math.max(10, width - left - right);
    const ph = Math.max(10, height - M.top - M.bottom);
    const sx = (x: number) => left + ((x - x0) / (x1 - x0)) * pw;
    const sy = (y: number) => M.top + (1 - (y - y0) / (y1 - y0)) * ph;
    const xTicks = Array.from({ length: 5 }, (_, i) => x0 + ((x1 - x0) * i) / 4);
    return { x0, x1, pw, ph, sx, sy, yTicks, xTicks, left };
  }, [clean, refLines, width, height, yFormat]);

  if (!geo) {
    return (
      <div ref={wrap} className="chart-empty" style={{ height }}>
        {emptyText ?? "Noch zu wenige Datenpunkte für ein Diagramm."}
      </div>
    );
  }
  const { sx, sy, pw, ph, yTicks, xTicks, x0, x1, left } = geo;

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const x = x0 + (px / rect.width) * (x1 - x0);
    setHover(nearest(base, x));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const cur = hover ?? base.length - 1;
    setHover(Math.max(0, Math.min(base.length - 1, cur + (e.key === "ArrowRight" ? 1 : -1))));
  };

  const hx = hover !== null ? base[hover]?.x : undefined;
  const tipLeft = hx !== undefined ? sx(hx) : 0;
  const flip = tipLeft > width - 200;

  return (
    <div className="chart">
      <div
        ref={wrap}
        className="chart-plot"
        tabIndex={0}
        role="img"
        aria-label={ariaLabel}
        onKeyDown={onKey}
        onFocus={() => setHover(base.length - 1)}
        onBlur={() => setHover(null)}
      >
        <svg width={width} height={height} aria-hidden="true">
          {yTicks.map((t) => (
            <g key={`y${t}`}>
              <line className="grid" x1={left} x2={left + pw} y1={sy(t)} y2={sy(t)} />
              <text className="tick" x={left - 8} y={sy(t)} dy="0.32em" textAnchor="end">
                {yFormat(t)}
              </text>
            </g>
          ))}
          <line className="axis" x1={left} x2={left + pw} y1={M.top + ph} y2={M.top + ph} />
          {xTicks.map((t, i) => (
            <text
              key={`x${i}`}
              className="tick"
              x={sx(t)}
              y={M.top + ph + 18}
              textAnchor={i === 0 ? "start" : i === xTicks.length - 1 ? "end" : "middle"}
            >
              {(xTick ?? xFormat)(t)}
            </text>
          ))}
          {refLines.map((r) => (
            <g key={`r${r.label}`}>
              <line className="refline" x1={left} x2={left + pw} y1={sy(r.y)} y2={sy(r.y)} />
              <text className="reflabel" x={left + pw} y={sy(r.y) - 5} textAnchor="end">
                {r.label} {yFormat(r.y)}
              </text>
            </g>
          ))}
          {clean.map((s, i) => {
            const d = s.points.map((p, j) => `${j ? "L" : "M"}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join("");
            const last = s.points[s.points.length - 1];
            return (
              <g key={s.name}>
                <path d={d} className="line" style={{ stroke: `var(--series-${i + 1})` }} />
                {last && (
                  <>
                    <circle cx={sx(last.x)} cy={sy(last.y)} r={4} className="dot" style={{ fill: `var(--series-${i + 1})` }} />
                    <text className="endlabel" x={sx(last.x) + 9} y={sy(last.y)} dy="0.32em">
                      {yFormat(last.y)}
                    </text>
                  </>
                )}
              </g>
            );
          })}
          {hx !== undefined && (
            <g>
              <line className="crosshair" x1={sx(hx)} x2={sx(hx)} y1={M.top} y2={M.top + ph} />
              {clean.map((s, i) => {
                const p = s.points[nearest(s.points, hx)];
                return p ? (
                  <circle key={s.name} cx={sx(p.x)} cy={sy(p.y)} r={4} className="dot" style={{ fill: `var(--series-${i + 1})` }} />
                ) : null;
              })}
            </g>
          )}
          <rect
            x={left}
            y={M.top}
            width={pw}
            height={ph}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
        {hx !== undefined && (
          <div className="tooltip" style={{ left: flip ? undefined : tipLeft + 12, right: flip ? width - tipLeft + 12 : undefined, top: M.top }}>
            <div className="tooltip-x">{xFormat(hx)}</div>
            {clean.map((s, i) => {
              const p = s.points[nearest(s.points, hx)];
              return (
                <div key={s.name} className="tooltip-row">
                  <span className="linekey" style={{ background: `var(--series-${i + 1})` }} />
                  <strong>{p ? yFormat(p.y) : "–"}</strong>
                  <span className="muted">{s.name}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {clean.length > 1 && (
        <div className="legend">
          {clean.map((s, i) => (
            <span key={s.name}>
              <span className="linekey" style={{ background: `var(--series-${i + 1})` }} /> {s.name}
            </span>
          ))}
        </div>
      )}
      <details className="tableview">
        <summary>Als Tabelle anzeigen</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Zeit</th>
                {clean.map((s) => (
                  <th key={s.name} className="num">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {base
                .slice(-60)
                .reverse()
                .map((p) => (
                  <tr key={p.x}>
                    <td>{xFormat(p.x)}</td>
                    {clean.map((s) => {
                      const q = s.points[nearest(s.points, p.x)];
                      return (
                        <td key={s.name} className="num">
                          {q ? yFormat(q.y) : "–"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
