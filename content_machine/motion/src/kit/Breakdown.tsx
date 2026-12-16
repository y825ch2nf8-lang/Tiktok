// breakdown-Skill: Blender-Explosionsansicht (PNG-Folge, transparent) + Beschriftungen,
// die an den Teilen kleben (Bildschirmpositionen aus parts.json, von motion/blender/*.py geschrieben).
import React from "react";
import { Img, staticFile } from "remotion";
import { C, lin } from "./core";

export type PartLabel = { part: string; text: string; at: number; dx?: number; dy?: number; color?: string };

export const Breakdown: React.FC<{
  t: number; at: number; dur: number; folder: string; frames: number; track: Record<string, [number, number]>[];
  x: number; y: number; size: number; labels?: PartLabel[];
}> = ({ t, at, dur, folder, frames, track, x, y, size, labels = [] }) => {
  if (t < at) return null;
  const fi = Math.max(0, Math.min(frames - 1, Math.floor(((t - at) / dur) * frames)));
  const row = track[fi];
  return (
    <div style={{ position: "absolute", left: x, top: y, width: size, height: size, opacity: lin(t, at, at + 0.2) }}>
      <Img src={staticFile(`${folder}/f_${String(fi + 1).padStart(4, "0")}.png`)} style={{ width: size, height: size, filter: "drop-shadow(0 30px 50px rgba(0,0,0,.6))" }} />
      <svg width={size} height={size} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        {labels.map((l, i) => {
          if (!row[l.part]) return null;
          const px = row[l.part][0] * size, py = row[l.part][1] * size;
          const lx = px + (l.dx ?? 140), ly = py + (l.dy ?? -90);
          const a = lin(t, l.at, l.at + 0.25);
          const col = l.color ?? C.cyan;
          const w = l.text.length * 21 + 36;
          return (
            <g key={i} opacity={a}>
              <circle cx={px} cy={py} r={10} fill={col} />
              <path d={`M${px} ${py} L${lx} ${ly}`} stroke={col} strokeWidth={4} strokeDasharray={300} strokeDashoffset={300 * (1 - a)} />
              <rect x={(l.dx ?? 140) >= 0 ? lx : lx - w} y={ly - 30} width={w} height={60} rx={12} fill="rgba(0,0,0,.82)" stroke={col} strokeWidth={3} />
              <text x={(l.dx ?? 140) >= 0 ? lx + w / 2 : lx - w / 2} y={ly + 11} fill="#fff" fontFamily="Mono" fontSize={32} textAnchor="middle" letterSpacing={2}>{l.text}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
