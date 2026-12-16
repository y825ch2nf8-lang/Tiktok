// stick-figure-Skill: Strichmännchen mit Posen und Sprechblasen (eigener, schlichter Stil).
import React from "react";
import { interpolate } from "remotion";
import { C, lin, usePop } from "./core";

export type Pose = "stand" | "shrug" | "point" | "whisper" | "angry" | "think";

// Gelenkwinkel je Pose (Grad, 0 = nach unten): [linker Oberarm, linker Unterarm, rechter Oberarm, rechter Unterarm]
const POSES: Record<Pose, number[]> = {
  stand: [10, 5, -10, -5],
  shrug: [70, 150, -70, -150],
  point: [10, 5, -95, -95],
  whisper: [20, 140, -10, -5],
  angry: [40, 160, -40, -160],
  think: [10, 5, -40, -165],
};

const limb = (x: number, y: number, a1: number, a2: number, l1: number, l2: number) => {
  const r = Math.PI / 180;
  const ex = x + Math.sin(a1 * r) * l1, ey = y + Math.cos(a1 * r) * l1;
  const hx = ex + Math.sin(a2 * r) * l2, hy = ey + Math.cos(a2 * r) * l2;
  return `M${x} ${y} L${ex} ${ey} L${hx} ${hy}`;
};

/** Figur steht mit den Füßen auf (x, y). `from`→`to` wechselt die Pose weich ab `at`. */
export const StickFigure: React.FC<{
  t: number; x: number; y: number; scale?: number; from?: Pose; to?: Pose; at?: number; color?: string; accent?: string;
  enter?: number; bob?: boolean; flip?: boolean; face?: "neutral" | "angry" | "sly" | "sad";
}> = ({ t, x, y, scale = 1, from = "stand", to, at = 0, color = "#F5F5F5", accent, enter = 0, bob = true, flip = false, face = "neutral" }) => {
  const k = to ? lin(t, at, at + 0.3) : 0;
  const A = POSES[from].map((v, i) => v + ((to ? POSES[to][i] : v) - v) * k);
  const pop = usePop(enter);
  const b = bob ? Math.sin(t * 5) * 3 : 0;
  const sw = 11;
  return (
    <g transform={`translate(${x} ${y + (1 - pop) * 60}) scale(${scale * (flip ? -1 : 1)} ${scale})`} opacity={Math.min(1, pop * 2)}
      stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
      <path d="M0 -150 L-28 0 M0 -150 L28 0" />
      <path d={`M0 ${-150 + b} L0 ${-290 + b}`} />
      <path d={limb(0, -270 + b, A[0], A[1], 62, 58)} />
      <path d={limb(0, -270 + b, A[2], A[3], 62, 58)} />
      <circle cx={0} cy={-330 + b} r={42} fill={accent ?? "#11161C"} />
      {/* Gesicht */}
      <g strokeWidth={6}>
        <circle cx={-14} cy={-336 + b} r={2} fill={color} />
        <circle cx={14} cy={-336 + b} r={2} fill={color} />
        {face === "angry" && <path d={`M-24 -352 L-6 -344 M24 -352 L6 -344`} transform={`translate(0 ${b})`} />}
        {face === "sad" && <path d={`M-12 -310 Q0 -320 12 -310`} transform={`translate(0 ${b})`} />}
        {face === "sly" && <path d={`M-12 -314 Q4 -306 14 -318`} transform={`translate(0 ${b})`} />}
        {face === "neutral" && <path d={`M-10 -314 L10 -314`} transform={`translate(0 ${b})`} />}
        {face === "angry" && <path d={`M-12 -308 Q0 -318 12 -308`} transform={`translate(0 ${b})`} />}
      </g>
    </g>
  );
};

/** Comic-Sprechblase (HTML, absolut positioniert). Spitze zeigt nach `tail` (left/right). */
export const SpeechBubble: React.FC<{
  t: number; at: number; text: string; x: number; y: number; w?: number; size?: number; tail?: "left" | "right";
  color?: string; ink?: string; shout?: boolean; out?: number;
}> = ({ t, at, text, x, y, w = 620, size = 64, tail = "left", color = "#FFFFFF", ink = "#111", shout = false, out = 1e9 }) => {
  const p = usePop(at, { damping: 10, stiffness: 260, mass: 0.6 });
  if (t < at || t > out) return null;
  const wob = shout ? Math.sin(t * 60) * 2 : 0;
  return (
    <div style={{
      position: "absolute", left: x, top: y, width: w, transformOrigin: tail === "left" ? "10% 100%" : "90% 100%",
      transform: `scale(${interpolate(p, [0, 1], [0.3, 1])}) rotate(${wob}deg)`, opacity: Math.min(1, p * 2),
    }}>
      <div style={{
        background: color, color: ink, fontFamily: "Display", fontSize: size, lineHeight: 1.05, padding: "26px 34px",
        borderRadius: shout ? 18 : 48, border: `6px solid ${ink}`, boxShadow: "0 18px 40px rgba(0,0,0,.5)", textAlign: "center",
      }}>{text}</div>
      <svg width={80} height={60} style={{ position: "absolute", bottom: -52, [tail === "left" ? "left" : "right"]: 60 }}>
        <path d={tail === "left" ? "M6 0 L20 56 L60 0" : "M74 0 L60 56 L20 0"} fill={color} stroke={ink} strokeWidth={6} strokeLinejoin="round" />
        <rect x={0} y={0} width={80} height={6} fill={color} />
      </svg>
    </div>
  );
};

export { C };
