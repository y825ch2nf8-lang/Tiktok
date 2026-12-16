// minimal-graphics-Skill: Ideen mit Punkten, Formen und sauberer 2D-Animation.
import React from "react";
import { Easing, random } from "remotion";
import { C, lin } from "./core";

/**
 * Raster aus `cols × rows` Punkten, das in einer Welle erscheint.
 * Ab `hlAt` färben sich `hlCount` zufällige Punkte (Seed) nacheinander in `hlColor`.
 */
export const DotGrid: React.FC<{
  t: number; at: number; cols: number; rows: number; size: number; hlAt?: number; hlCount?: number; hlDur?: number;
  hlColor?: string; base?: string; seed?: string;
}> = ({ t, at, cols, rows, size, hlAt = 1e9, hlCount = 0, hlDur = 0.9, hlColor = C.red, base = "#C9D6E3", seed = "fach" }) => {
  const n = cols * rows, cell = size / cols, r = cell * 0.36;
  // deterministische Reihenfolge für die Markierung
  const order = React.useMemo(() => {
    const idx = Array.from({ length: n }, (_, i) => i);
    idx.sort((a, b) => random(`${seed}${a}`) - random(`${seed}${b}`));
    const rank = new Array(n);
    idx.forEach((v, i) => { rank[v] = i; });
    return rank as number[];
  }, [n, seed]);
  const shown = lin(t, hlAt, hlAt + hlDur, 0, hlCount, Easing.inOut(Easing.quad));
  return (
    <svg width={size} height={(size / cols) * rows}>
      {Array.from({ length: n }).map((_, i) => {
        const cx = (i % cols) * cell + cell / 2, cy = Math.floor(i / cols) * cell + cell / 2;
        // Welle von links oben nach rechts unten
        const w = ((i % cols) + Math.floor(i / cols)) / (cols + rows);
        const a = lin(t, at + w * 0.8, at + w * 0.8 + 0.25);
        const hl = order[i] < shown;
        return <circle key={i} cx={cx} cy={cy} r={r * (hl ? 1.25 : a)} fill={hl ? hlColor : base} opacity={hl ? 1 : 0.55 * a} />;
      })}
    </svg>
  );
};

/** Linie, die sich zeichnet (SVG-Pfad mit bekannter Länge). */
export const DrawPath: React.FC<{ d: string; t: number; a: number; b: number; color?: string; w?: number; len?: number }> =
  ({ d, t, a, b, color = C.cyan, w = 4, len = 1400 }) => {
    const p = lin(t, a, b, 0, 1, Easing.inOut(Easing.cubic));
    return <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"
      strokeDasharray={len} strokeDashoffset={len * (1 - p)} />;
  };

/** Risslinien, die von einem Punkt ausgehen (Durchbruch). */
export const Cracks: React.FC<{ t: number; at: number; x: number; y: number; n?: number; len?: number; color?: string }> =
  ({ t, at, x, y, n = 9, len = 160, color = "#FFE2B8" }) => {
    const p = lin(t, at, at + 0.35);
    return (
      <g>
        {Array.from({ length: n }).map((_, i) => {
          const ang = (i / n) * Math.PI * 2 + random(`ca${i}`) * 0.5;
          const l = len * (0.5 + random(`cl${i}`) * 0.7);
          const mx = x + Math.cos(ang) * l * 0.5 + (random(`cm${i}`) - 0.5) * 30, my = y + Math.sin(ang) * l * 0.5 + (random(`cn${i}`) - 0.5) * 30;
          const ex = x + Math.cos(ang) * l, ey = y + Math.sin(ang) * l;
          const L = l * 1.2;
          return <path key={i} d={`M${x} ${y} L${mx} ${my} L${ex} ${ey}`} stroke={color} strokeWidth={4} fill="none"
            strokeDasharray={L} strokeDashoffset={L * (1 - p)} strokeLinecap="round" />;
        })}
      </g>
    );
  };
