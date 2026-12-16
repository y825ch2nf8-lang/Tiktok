// Gemeinsame Helfer für alle Motion-Skills (graph, minimal-graphics, map-route, stick-figure, breakdown).
import React from "react";
import {
  AbsoluteFill, Easing, Img, continueRender, delayRender, interpolate, spring, staticFile,
  useCurrentFrame, useVideoConfig,
} from "remotion";

export const FPS = 30;
export const C = {
  white: "#F5F5F5", gold: "#FFD34D", orange: "#FF8A3D", cyan: "#59C8FF", red: "#FF3B30",
  green: "#3DDC84", ink: "#0B1118", panel: "rgba(6,12,20,.82)", grey: "#9FB3C8",
};
export const GOLD = "linear-gradient(180deg,#FFF2A8 0%,#FFD34D 45%,#E59A00 100%)";

// Schriften einmal laden (Display = Inter Display Black, Body = Inter Bold, Mono = JetBrains Mono)
let loaded = false;
export const loadFonts = () => {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  const h = delayRender("fonts");
  const faces = [
    new FontFace("Display", `url(${staticFile("InterDisplay-Black.otf")})`),
    new FontFace("Body", `url(${staticFile("Inter-Bold.otf")})`),
    new FontFace("Mono", `url(${staticFile("JetBrainsMono-Bold.ttf")})`),
  ];
  Promise.all(faces.map((f) => f.load())).then((ls) => { ls.forEach((f) => document.fonts.add(f)); continueRender(h); });
};

export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const easeOut = Easing.bezier(0.22, 1, 0.36, 1);
export const lin = (t: number, a: number, b: number, from = 0, to = 1, e: (x: number) => number = easeOut) =>
  interpolate(t, [a, b], [from, to], { ...clamp, easing: e });

/** Feder-Pop ab Zeitpunkt `at` (s). 0 → 1 mit leichtem Überschwingen. */
export const usePop = (at: number, cfg = { damping: 11, stiffness: 190, mass: 0.6 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: f - Math.round(at * FPS), fps, config: cfg });
};

/** Kamera-Shake: abklingende Schwingung nach jedem Treffer in `hits` (s). */
export const shake = (t: number, hits: number[], amp = 26) => {
  let x = 0, y = 0, r = 0;
  for (const h of hits) {
    const d = t - h;
    if (d < 0 || d > 0.35) continue;
    const k = Math.exp(-d * 14) * amp;
    x += Math.sin(d * 95) * k; y += Math.cos(d * 77) * k * 0.7; r += Math.sin(d * 60) * k * 0.03;
  }
  return `translate(${x}px,${y}px) rotate(${r}deg)`;
};

/** 3D-Kulisse (assets/plates) als Hintergrund mit langsamem Zoom + Abdunklung oben/unten. */
export const Plate: React.FC<{ src: string; t: number; a: number; b: number; z0?: number; z1?: number; filter?: string; dim?: number }> =
  ({ src, t, a, b, z0 = 1.04, z1 = 1.14, filter, dim = 0 }) => (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Img src={staticFile(src)} style={{
        width: "100%", height: "100%", objectFit: "cover",
        transform: `scale(${interpolate(t, [a, b], [z0, z1], clamp)})`, filter,
      }} />
      <AbsoluteFill style={{ background: "linear-gradient(180deg,rgba(0,0,0,.55) 0%,rgba(0,0,0,.05) 30%,rgba(0,0,0,.15) 60%,rgba(0,0,0,.7) 100%)" }} />
      {dim > 0 && <AbsoluteFill style={{ background: `rgba(0,0,0,${dim})` }} />}
    </AbsoluteFill>
  );

/** Dunkles Glas-Panel für Grafiken (sicher innerhalb x 70–1010). */
export const Panel: React.FC<{ t: number; at: number; top: number; height: number; children: React.ReactNode; border?: string }> =
  ({ t, at, top, height, children, border = C.cyan }) => {
    const s = lin(t, at, at + 0.3);
    return (
      <div style={{
        position: "absolute", left: 70, top, width: 940, height, opacity: s,
        transform: `translateY(${(1 - s) * 70}px)`, background: C.panel, border: `2px solid ${border}55`,
        borderRadius: 30, boxShadow: "0 30px 80px rgba(0,0,0,.6)", overflow: "hidden",
      }}>{children}</div>
    );
  };

/** Großes Wort, das ins Bild knallt (Kinetic Type). */
export const Slam: React.FC<{ t: number; at: number; text: string; top: number; color?: string; size?: number; left?: number; center?: boolean; out?: number }> =
  ({ t, at, text, top, color = C.white, size = 200, left = 100, center = false, out = 0 }) => {
    const p = usePop(at, { damping: 13, stiffness: 240, mass: 0.6 });
    if (t < at) return null;
    return (
      <div style={{
        position: "absolute", top, left: center ? 0 : left, right: center ? 0 : undefined, textAlign: center ? "center" : "left",
        fontFamily: "Display", fontSize: size, lineHeight: 1, color, opacity: 1 - out, filter: `blur(${out * 12}px)`,
        transform: `translateX(${(1 - p) * 300}px) scale(${interpolate(p, [0, 1], [1.4, 1])}) skewX(${(1 - p) * -14}deg)`,
        textShadow: "0 16px 50px rgba(0,0,0,.85)",
      }}>{text}</div>
    );
  };

/** Roter Stempel (z. B. „DIREKT DARUNTER“). */
export const Stamp: React.FC<{ t: number; at: number; text: string; top: number; color?: string; size?: number; rot?: number }> =
  ({ t, at, text, top, color = C.red, size = 74, rot = -7 }) => {
    const p = usePop(at, { damping: 9, stiffness: 260, mass: 0.7 });
    if (t < at) return null;
    return (
      <div style={{
        position: "absolute", left: 0, right: 0, top, display: "flex", justifyContent: "center",
        transform: `rotate(${rot}deg) scale(${interpolate(p, [0, 1], [1.8, 1])})`, opacity: Math.min(1, p * 1.5),
      }}>
        <div style={{
          fontFamily: "Display", fontSize: size, color, border: `7px solid ${color}`, borderRadius: 14,
          padding: "6px 26px", letterSpacing: 4, background: "rgba(0,0,0,.4)",
        }}>{text}</div>
      </div>
    );
  };

/** Schreibmaschinen-Zeile mit Cursor. */
export const TypeLine: React.FC<{ t: number; at: number; dur?: number; text: string; top: number; size?: number; color?: string }> =
  ({ t, at, dur = 0.6, text, top, size = 46, color = "#F5F0E6" }) => {
    if (t < at) return null;
    const n = Math.floor(lin(t, at, at + dur, 0, text.length, Easing.linear));
    return (
      <div style={{
        position: "absolute", top, left: 0, right: 0, textAlign: "center", fontFamily: "Mono", fontSize: size,
        letterSpacing: 8, color, textShadow: "0 4px 20px rgba(0,0,0,.85)",
      }}>
        {text.slice(0, n)}<span style={{ opacity: Math.floor(t * 4) % 2 ? 1 : 0.2, color: C.gold }}>▌</span>
      </div>
    );
  };
