// map-route-Skill: gezeichnete Stadtkarte (prozedural, keine echten Kartendaten), Pins fallen,
// eine Route zeichnet sich, die Kamera fährt/zoomt zwischen Keyframes.
import React from "react";
import { Easing, interpolate, random } from "remotion";
import { C, clamp, lin, usePop } from "./core";

export type Pin = { x: number; y: number; label: string; at: number; color?: string };
export type Block = { x: number; y: number; w: number; h: number; label?: string; at: number; color?: string };
export type Cam = { t: number; x: number; y: number; zoom: number };

const WORLD = 2000;

const camAt = (t: number, cams: Cam[]) => {
  if (t <= cams[0].t) return cams[0];
  for (let i = 0; i < cams.length - 1; i++) {
    const a = cams[i], b = cams[i + 1];
    if (t <= b.t) {
      const k = Easing.inOut(Easing.cubic)((t - a.t) / (b.t - a.t));
      return { t, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, zoom: a.zoom * Math.pow(b.zoom / a.zoom, k) };
    }
  }
  return cams[cams.length - 1];
};

const PinMark: React.FC<{ t: number; p: Pin; s: number }> = ({ t, p, s }) => {
  const pop = usePop(p.at, { damping: 9, stiffness: 220, mass: 0.6 });
  if (t < p.at) return null;
  const col = p.color ?? C.red;
  const ring = lin(t, p.at, p.at + 0.8);
  const k = 1 / s; // Pins bleiben gleich groß, egal wie weit gezoomt ist
  return (
    <g transform={`translate(${p.x} ${p.y}) scale(${k})`}>
      <circle r={30 + ring * 120} fill="none" stroke={col} strokeWidth={6 * (1 - ring)} opacity={1 - ring} />
      <g transform={`translate(0 ${-(1 - pop) * 160}) scale(${interpolate(pop, [0, 1], [0.4, 1])})`}>
        <path d="M0 0 C -26 -40 -44 -58 -44 -86 A 44 44 0 1 1 44 -86 C 44 -58 26 -40 0 0 Z" fill={col} stroke="#fff" strokeWidth={5} />
        <circle cy={-86} r={16} fill="#fff" />
      </g>
      <g opacity={lin(t, p.at + 0.15, p.at + 0.4)}>
        <rect x={-p.label.length * 12 - 22} y={20} width={p.label.length * 24 + 44} height={58} rx={12} fill="rgba(0,0,0,.78)" stroke={col} strokeWidth={3} />
        <text y={60} fill="#fff" fontFamily="Mono" fontSize={34} textAnchor="middle" letterSpacing={2}>{p.label}</text>
      </g>
    </g>
  );
};

export const MapRoute: React.FC<{
  t: number; at: number; width?: number; height?: number; cams: Cam[]; pins?: Pin[]; blocks?: Block[];
  route?: { pts: [number, number][]; a: number; b: number; color?: string; dash?: boolean; label?: string };
  river?: boolean; seed?: string; outline?: string;
}> = ({ t, at, width = 940, height = 900, cams, pins = [], blocks = [], route, river = true, seed = "map", outline }) => {
  const cam = camAt(t, cams);
  const s = cam.zoom * (width / WORLD);
  const tx = width / 2 - cam.x * s, ty = height / 2 - cam.y * s;
  const show = lin(t, at, at + 0.4);
  // Straßenraster (leicht verdreht, Hauptstraßen dicker)
  const streets: React.ReactNode[] = [];
  for (let i = 0; i < 26; i++) {
    const off = (i / 25) * WORLD + (random(`${seed}o${i}`) - 0.5) * 50;
    const main = i % 5 === 0;
    const sw = main ? 14 : 5;
    const col = main ? "#3A4A5C" : "#24303D";
    const tilt = (random(`${seed}t${i}`) - 0.5) * 80;
    streets.push(<line key={`h${i}`} x1={0} y1={off} x2={WORLD} y2={off + tilt} stroke={col} strokeWidth={sw} />);
    streets.push(<line key={`v${i}`} x1={off} y1={0} x2={off - tilt} y2={WORLD} stroke={col} strokeWidth={sw} />);
  }
  const len = route ? route.pts.slice(1).reduce((acc, p, i) => acc + Math.hypot(p[0] - route.pts[i][0], p[1] - route.pts[i][1]), 0) : 0;
  const rp = route ? lin(t, route.a, route.b, 0, 1, Easing.inOut(Easing.cubic)) : 0;
  return (
    <svg width={width} height={height} style={{ opacity: show }}>
      <rect width={width} height={height} fill="#0E151D" />
      <g transform={`translate(${tx} ${ty}) scale(${s})`}>
        {/* Parks / Blöcke als Textur */}
        {Array.from({ length: 70 }).map((_, i) => (
          <rect key={i} x={random(`${seed}bx${i}`) * WORLD} y={random(`${seed}by${i}`) * WORLD} width={30 + random(`${seed}bw${i}`) * 70}
            height={30 + random(`${seed}bh${i}`) * 70} fill={random(`${seed}bc${i}`) > 0.8 ? "#16301F" : "#18212B"} />
        ))}
        {streets}
        {river && <path d="M-50 620 C 400 520 700 900 1100 820 S 1700 560 2050 700" stroke="#1D4E7A" strokeWidth={46} fill="none" opacity=".85" />}
        {outline && <path d={outline} fill="none" stroke={C.cyan} strokeWidth={10 / s} strokeDasharray={`${30 / s} ${18 / s}`} opacity={lin(t, at + 0.2, at + 0.8)} />}
        {blocks.map((b, i) => {
          const p = lin(t, b.at, b.at + 0.35);
          return (
            <g key={i} opacity={p}>
              <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={8} fill={`${b.color ?? C.cyan}33`} stroke={b.color ?? C.cyan} strokeWidth={6} />
              {b.label && <text x={b.x + b.w / 2} y={b.y - 20} fill={b.color ?? C.cyan} fontFamily="Mono" fontSize={44 / Math.max(1, s * 1.4)}
                textAnchor="middle" letterSpacing={3}>{b.label}</text>}
            </g>
          );
        })}
        {route && (
          <path d={`M${route.pts.map((p) => p.join(" ")).join(" L")}`} fill="none" stroke={route.color ?? C.orange}
            strokeWidth={route.dash ? 16 : 22} strokeLinecap="round" strokeLinejoin="round"
            strokeDasharray={route.dash ? `${len * rp} ${len}` : len} strokeDashoffset={route.dash ? 0 : len * (1 - rp)}
            style={{ filter: `drop-shadow(0 0 14px ${route.color ?? C.orange})` }} />
        )}
        {pins.map((p, i) => <PinMark key={i} t={t} p={p} s={s} />)}
      </g>
    </svg>
  );
};

export { clamp };
