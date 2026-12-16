// graph-Skill: Zahlen, die sich selbst aufbauen – Zähler, Ring (Donut), Balkenvergleich, Linie.
import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { C, FPS, GOLD, lin, usePop } from "./core";

/** Ziffern rollen wie ein Spielautomat und landen von links nach rechts. `value` z. B. "10.000.000". */
export const SlotNumber: React.FC<{ t: number; at: number; value: string; size?: number; step?: number; gradient?: string; suffix?: string; suffixAt?: number }> =
  ({ t, at, value, size = 124, step = 0.075, gradient = GOLD, suffix, suffixAt }) => {
    const f = useCurrentFrame();
    const { fps } = useVideoConfig();
    const sp = usePop(suffixAt ?? at + 0.8);
    let k = 0;
    const txt = (ch: string, key: number, w = 0.62) => (
      <div key={key} style={{ fontFamily: "Display", fontSize: size, lineHeight: `${size * 1.05}px`, width: size * w, textAlign: "center",
        backgroundImage: gradient, WebkitBackgroundClip: "text", color: "transparent" }}>{ch}</div>
    );
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "flex-end", opacity: lin(t, at - 0.1, at + 0.12) }}>
        {value.split("").map((ch, i) => {
          if (!/[0-9]/.test(ch)) return txt(ch, i, 0.28);
          const land = at + 0.12 + k++ * step;
          const d = Number(ch);
          const s = spring({ frame: f - Math.round(land * FPS), fps, config: { damping: 12, stiffness: 220, mass: 0.5 } });
          const spinning = t < land;
          const pos = spinning ? ((t - at) * 38) % 10 : d + (1 - s) * -0.9;
          const h = size * 1.05;
          return (
            <div key={i} style={{ height: h, overflow: "hidden", width: size * 0.62 }}>
              <div style={{ transform: `translateY(${-pos * h}px)`, filter: spinning ? "blur(3px)" : "none" }}>
                {Array.from({ length: 11 }).map((_, j) => (
                  <div key={j} style={{ height: h, lineHeight: `${h}px`, textAlign: "center", fontFamily: "Display", fontSize: size,
                    backgroundImage: gradient, WebkitBackgroundClip: "text", color: "transparent" }}>{j % 10}</div>
                ))}
              </div>
            </div>
          );
        })}
        {suffix && (
          <div style={{ fontFamily: "Display", fontSize: size, lineHeight: `${size * 1.05}px`, marginLeft: 18,
            backgroundImage: gradient, WebkitBackgroundClip: "text", color: "transparent",
            transform: `scale(${t < (suffixAt ?? 0) ? 0 : interpolate(sp, [0, 1], [2.4, 1])})` }}>{suffix}</div>
        )}
      </div>
    );
  };

/** Zahl zählt hoch (ganzzahlig), z. B. 0 → 45. */
export const CountUp: React.FC<{ t: number; at: number; dur?: number; to: number; from?: number; style?: React.CSSProperties; suffix?: string }> =
  ({ t, at, dur = 0.5, to, from = 0, style, suffix = "" }) => (
    <span style={style}>{Math.round(lin(t, at, at + dur, from, to, Easing.out(Easing.cubic)))}{suffix}</span>
  );

/** Ring-Diagramm, der sich bis `pct` füllt. */
export const Donut: React.FC<{ t: number; at: number; pct: number; label: string; color?: string; size?: number; dur?: number }> =
  ({ t, at, pct, label, color = C.cyan, size = 460, dur = 0.9 }) => {
    const p = lin(t, at, at + dur, 0, pct / 100, Easing.inOut(Easing.cubic));
    const r = size / 2 - 34, c = 2 * Math.PI * r;
    const pop = usePop(at);
    return (
      <div style={{ position: "relative", width: size, height: size, transform: `scale(${interpolate(pop, [0, 1], [0.6, 1])})`, opacity: Math.min(1, pop * 2) }}>
        <svg width={size} height={size}>
          <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,.12)" strokeWidth={46} fill="none" />
          <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={46} fill="none" strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c * (1 - p)} transform={`rotate(-90 ${size / 2} ${size / 2})`}
            style={{ filter: `drop-shadow(0 0 18px ${color}88)` }} />
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <div style={{ fontFamily: "Display", fontSize: size * 0.3, color: "#fff", lineHeight: 1 }}>{Math.round(p * 100)}%</div>
          <div style={{ fontFamily: "Mono", fontSize: 30, letterSpacing: 4, color: C.grey, marginTop: 8 }}>{label}</div>
        </div>
      </div>
    );
  };

/** Zwei (oder mehr) Balken nebeneinander, wachsen nacheinander. */
export type Bar = { label: string; pct: number; at: number; color: string };
export const BarCompare: React.FC<{ t: number; bars: Bar[]; height?: number; width?: number }> = ({ t, bars, height = 620, width = 760 }) => {
  const bw = 220, gap = (width - bars.length * bw) / (bars.length + 1);
  return (
    <svg width={width} height={height + 140}>
      <line x1={0} y1={height} x2={width} y2={height} stroke="#E8EEF5" strokeWidth={4} />
      {[25, 50, 75, 100].map((g) => (
        <g key={g}>
          <line x1={0} y1={height - (height - 60) * g / 100} x2={width} y2={height - (height - 60) * g / 100} stroke="#fff" strokeOpacity=".08" strokeWidth={2} />
          <text x={6} y={height - (height - 60) * g / 100 - 8} fill={C.grey} fontFamily="Mono" fontSize={22} opacity=".6">{g}%</text>
        </g>
      ))}
      {bars.map((b, i) => {
        const p = lin(t, b.at, b.at + 0.7, 0, b.pct / 100, Easing.out(Easing.cubic));
        const h = (height - 60) * p;
        const x = gap + i * (bw + gap);
        return (
          <g key={i} opacity={lin(t, b.at - 0.15, b.at)}>
            <rect x={x} y={height - h} width={bw} height={h} rx={16} fill={b.color} style={{ filter: `drop-shadow(0 0 22px ${b.color}77)` }} />
            <text x={x + bw / 2} y={height - h - 24} fill="#fff" fontFamily="Display" fontSize={92} textAnchor="middle">{Math.round(p * 100)}%</text>
            <text x={x + bw / 2} y={height + 56} fill={C.white} fontFamily="Mono" fontSize={30} letterSpacing={2} textAnchor="middle">{b.label}</text>
          </g>
        );
      })}
    </svg>
  );
};
