// Motion-Graphics-Test: Anfang der Fakten-Story „Tunnelraub“ (10 s, 1080×1920).
// Timing kommt aus timeline_tunnel.json (Wort-Zeitstempel der ElevenLabs-Takes, Tempo 1.2).
import React from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  continueRender,
  delayRender,
  interpolate,
  random,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

const FPS = 30;
const GOLD = "linear-gradient(180deg,#FFF2A8 0%,#FFD34D 45%,#E59A00 100%)";
const ORANGE = "#FF8A3D";
const CYAN = "#59C8FF";
const RED = "#FF3B30";

// Wort-Zeitpunkte (s) aus der Timeline
const T = {
  w45: 0.56, meter: 1.36, tunnel: 1.627, tresor: 3.11, cut1: 3.982,
  geschaetzt: 4.219, zehn: 5.362, euro: 6.095, cut2: 6.742,
  rein: 6.963, raus: 7.83, weg: 8.622, glitch: 9.05,
};
const HITS = [T.w45, T.tresor, T.euro, T.rein, T.raus, T.weg];

const fontHandle = typeof window !== "undefined" ? delayRender("fonts") : 0;
if (typeof window !== "undefined") {
  const faces = [
    new FontFace("Display", `url(${staticFile("InterDisplay-Black.otf")})`),
    new FontFace("Body", `url(${staticFile("Inter-Bold.otf")})`),
    new FontFace("Mono", `url(${staticFile("JetBrainsMono-Bold.ttf")})`),
  ];
  Promise.all(faces.map((f) => f.load())).then((loaded) => {
    loaded.forEach((f) => document.fonts.add(f));
    continueRender(fontHandle);
  });
}

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.22, 1, 0.36, 1); // outQuint-artig: schnell rein, weich raus
const lin = (t: number, a: number, b: number, from = 0, to = 1, e = ease) =>
  interpolate(t, [a, b], [from, to], { ...clamp, easing: e });

const usePop = (at: number, cfg = { damping: 11, stiffness: 190, mass: 0.6 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: f - Math.round(at * FPS), fps, config: cfg });
};

// Kamera-Shake: abklingende Schwingung nach jedem Treffer
const shakeAt = (t: number) => {
  let x = 0, y = 0, r = 0;
  for (const h of HITS) {
    const d = t - h;
    if (d < 0 || d > 0.35) continue;
    const k = Math.exp(-d * 14) * 26;
    x += Math.sin(d * 95) * k;
    y += Math.cos(d * 77) * k * 0.7;
    r += Math.sin(d * 60) * k * 0.03;
  }
  return `translate(${x}px,${y}px) rotate(${r}deg)`;
};

const Plate: React.FC<{ src: string; t: number; a: number; b: number; z0: number; z1: number; filter?: string }> =
  ({ src, t, a, b, z0, z1, filter }) => (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Img
        src={staticFile(src)}
        style={{
          width: "100%", height: "100%", objectFit: "cover",
          transform: `scale(${interpolate(t, [a, b], [z0, z1], clamp)})`,
          filter,
        }}
      />
      <AbsoluteFill style={{ background: "linear-gradient(180deg,rgba(0,0,0,.55) 0%,rgba(0,0,0,.05) 30%,rgba(0,0,0,.15) 60%,rgba(0,0,0,.7) 100%)" }} />
    </AbsoluteFill>
  );

/* ---------------- Szene 1: 45 Meter + Querschnitt ---------------- */

const TUN = { x0: 250, y0: 420, x1: 285, y1: 590, x2: 640, y2: 590 };
const SEG1 = Math.hypot(TUN.x1 - TUN.x0, TUN.y1 - TUN.y0);
const SEG2 = TUN.x2 - TUN.x1;
const TLEN = SEG1 + SEG2;
const tunnelPoint = (p: number) => {
  const d = p * TLEN;
  if (d <= SEG1) {
    const k = d / SEG1;
    return [TUN.x0 + (TUN.x1 - TUN.x0) * k, TUN.y0 + (TUN.y1 - TUN.y0) * k];
  }
  return [TUN.x1 + (d - SEG1), TUN.y1];
};

const Draw: React.FC<{ d: string; t: number; a: number; b: number; color?: string; w?: number; len?: number; dash?: string }> =
  ({ d, t, a, b, color = CYAN, w = 4, len = 1400, dash }) => {
    const p = lin(t, a, b, 0, 1, Easing.inOut(Easing.cubic));
    return (
      <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray={dash ?? `${len}`} strokeDashoffset={dash ? 0 : len * (1 - p)}
        opacity={dash ? p : 1} />
    );
  };

const Schematic: React.FC<{ t: number }> = ({ t }) => {
  const show = lin(t, T.tunnel + 0.12, T.tunnel + 0.42);
  const p = lin(t, 1.78, 3.08, 0, 1, Easing.inOut(Easing.quad));
  const [tx, ty] = tunnelPoint(p);
  const hit = lin(t, T.tresor, T.tresor + 0.5, 1, 0, Easing.out(Easing.quad));
  const ring = lin(t, T.tresor, T.tresor + 0.7);
  const label = (txt: string, x: number, y: number, at: number, color = CYAN) => (
    <text x={x} y={y} fill={color} fontFamily="Mono" fontSize={30} letterSpacing={4} textAnchor="middle"
      opacity={lin(t, at, at + 0.25)}>{txt}</text>
  );
  return (
    <div style={{
      position: "absolute", left: 70, top: 680, width: 940, height: 820,
      opacity: show, transform: `translateY(${(1 - show) * 80}px)`,
      background: "rgba(6,12,20,.80)", border: `2px solid ${CYAN}55`, borderRadius: 30,
      boxShadow: "0 30px 80px rgba(0,0,0,.6)", backdropFilter: "blur(6px)",
    }}>
      <svg width={940} height={820} viewBox="0 0 940 820">
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M40 0H0V40" fill="none" stroke={CYAN} strokeOpacity=".08" strokeWidth="1.5" />
          </pattern>
          <linearGradient id="soil" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3B2A1C" stopOpacity=".55" />
            <stop offset="1" stopColor="#120C08" stopOpacity=".8" />
          </linearGradient>
          <filter id="glow"><feGaussianBlur stdDeviation="7" /></filter>
        </defs>
        <rect width="940" height="820" fill="url(#grid)" rx="30" />
        <rect x="20" y="300" width="900" height="500" fill="url(#soil)" opacity={lin(t, 1.7, 2.0)} />
        {/* Erdreich-Körnung */}
        {Array.from({ length: 46 }).map((_, i) => (
          <circle key={i} cx={40 + random(`sx${i}`) * 860} cy={320 + random(`sy${i}`) * 460}
            r={2 + random(`sr${i}`) * 4} fill="#8B6A4A" opacity={0.35 * lin(t, 1.8, 2.1)} />
        ))}
        <Draw d="M30 300 H910" t={t} a={1.65} b={1.95} w={4} len={880} color="#9FB3C8" />
        {/* Tiefgarage */}
        <Draw d="M70 300 V180 H300 V300 M70 300 V420 H300 V300" t={t} a={1.72} b={2.05} len={1000} />
        <Draw d="M100 220 H270 M100 260 H270" t={t} a={1.9} b={2.1} len={180} w={2} />
        {label("TIEFGARAGE", 185, 160, 1.9)}
        {/* Bank */}
        <Draw d="M600 300 V140 H860 V300 M580 140 L730 70 L880 140" t={t} a={1.8} b={2.12} len={1200} />
        <Draw d="M640 290 V170 M690 290 V170 M740 290 V170 M790 290 V170 M830 290 V170" t={t} a={1.95} b={2.2} len={130} w={3} />
        {label("BANK", 730, 55, 2.0)}
        {/* Tresor */}
        <rect x="640" y="520" width="190" height="130" rx="10"
          fill={`rgba(255,59,48,${0.12 + 0.55 * hit})`} stroke={hit > 0.02 || t > T.tresor ? RED : CYAN}
          strokeWidth={4} strokeDasharray="14 10" opacity={lin(t, 1.95, 2.25)} />
        <circle cx="735" cy="585" r={22} fill="none" stroke={t > T.tresor ? RED : CYAN} strokeWidth="4" opacity={lin(t, 2.05, 2.3)} />
        {label("TRESOR", 735, 690, 2.1, t > T.tresor ? RED : CYAN)}
        {t > T.tresor && (
          <circle cx="735" cy="585" r={40 + ring * 220} fill="none" stroke={RED} strokeWidth={6 * (1 - ring)} opacity={1 - ring} />
        )}
        {/* Tunnel */}
        <path d={`M${TUN.x0} ${TUN.y0} L${TUN.x1} ${TUN.y1} L${TUN.x2} ${TUN.y2}`} fill="none" stroke={ORANGE}
          strokeWidth="26" strokeLinejoin="round" strokeDasharray={TLEN} strokeDashoffset={TLEN * (1 - p)}
          opacity=".35" filter="url(#glow)" />
        <path d={`M${TUN.x0} ${TUN.y0} L${TUN.x1} ${TUN.y1} L${TUN.x2} ${TUN.y2}`} fill="none" stroke={ORANGE}
          strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={TLEN} strokeDashoffset={TLEN * (1 - p)} />
        {p > 0 && p < 1 && (
          <g>
            <circle cx={tx} cy={ty} r={20 + Math.sin(t * 40) * 4} fill="#FFE2B8" opacity=".9" filter="url(#glow)" />
            <circle cx={tx} cy={ty} r={9} fill="#fff" />
          </g>
        )}
        {/* Maßband */}
        <g opacity={lin(t, 2.0, 2.25)}>
          <path d={`M${TUN.x1} 735 H${TUN.x2}`} stroke="#E8EEF5" strokeWidth="3" />
          {Array.from({ length: 10 }).map((_, i) => {
            const x = TUN.x1 + (SEG2 * i) / 9;
            return <path key={i} d={`M${x} 722 V748`} stroke="#E8EEF5" strokeWidth="3" />;
          })}
          <text x={Math.max(TUN.x1, Math.min(tx, TUN.x2))} y={790} fill={ORANGE} fontFamily="Mono" fontSize={40}
            textAnchor="middle">{Math.round(45 * p)} m</text>
        </g>
      </svg>
    </div>
  );
};

export const Scene1: React.FC<{ t: number }> = ({ t }) => {
  const pop = usePop(T.w45);
  const n = Math.round(lin(t, T.w45, T.w45 + 0.42, 0, 45, Easing.out(Easing.cubic)));
  const meter = lin(t, T.meter, T.meter + 0.35);
  const up = lin(t, T.tunnel, T.tunnel + 0.38, 0, 1, Easing.inOut(Easing.cubic));
  const stamp = usePop(T.tresor + 0.08, { damping: 9, stiffness: 260, mass: 0.7 });
  const big = interpolate(pop, [0, 1], [2.3, 1]);
  return (
    <AbsoluteFill>
      <Plate src="tresor_loch.jpg" t={t} a={0} b={T.cut1} z0={1.05} z1={1.2} />
      {/* 45 METER */}
      <div style={{
        position: "absolute", left: 0, right: 0, top: interpolate(up, [0, 1], [560, 360]),
        transform: `scale(${big * interpolate(up, [0, 1], [1, 0.5])})`, transformOrigin: "50% 0%",
        textAlign: "center", opacity: t < T.w45 ? 0 : 1,
      }}>
        <div style={{
          fontFamily: "Display", fontSize: 430, lineHeight: 0.9, color: "#fff",
          textShadow: "0 18px 60px rgba(0,0,0,.65), 0 0 2px #000",
        }}>{n}</div>
        <div style={{
          fontFamily: "Display", fontSize: 120, color: ORANGE, letterSpacing: interpolate(meter, [0, 1], [70, 16]),
          opacity: meter, marginTop: -10, textShadow: "0 10px 40px rgba(0,0,0,.7)",
        }}>METER</div>
      </div>
      {t > T.tunnel + 0.1 && <Schematic t={t} />}
      {/* Stempel */}
      {t > T.tresor && (
        <div style={{
          position: "absolute", left: 0, right: 0, top: 1530, display: "flex", justifyContent: "center",
          transform: `rotate(-7deg) scale(${interpolate(stamp, [0, 1], [1.8, 1])})`, opacity: Math.min(1, stamp * 1.5),
        }}>
          <div style={{
            fontFamily: "Display", fontSize: 74, color: RED, border: `7px solid ${RED}`, borderRadius: 14,
            padding: "6px 26px", letterSpacing: 4, background: "rgba(0,0,0,.35)",
          }}>DIREKT DARUNTER</div>
        </div>
      )}
    </AbsoluteFill>
  );
};

/* ---------------- Szene 2: Geldzähler ---------------- */

const DigitRoll: React.FC<{ t: number; digit: number; land: number; start: number; size: number }> =
  ({ t, digit, land, start, size }) => {
    const f = useCurrentFrame();
    const { fps } = useVideoConfig();
    const s = spring({ frame: f - Math.round(land * FPS), fps, config: { damping: 12, stiffness: 220, mass: 0.5 } });
    const spinning = t < land;
    const spinPos = ((t - start) * 38) % 10; // schnelles Rollen
    const pos = spinning ? spinPos : digit + (1 - s) * -0.9;
    const h = size * 1.05;
    return (
      <div style={{ height: h, overflow: "hidden", display: "inline-block", width: size * 0.62 }}>
        <div style={{ transform: `translateY(${-pos * h}px)`, filter: spinning ? "blur(3px)" : "none" }}>
          {Array.from({ length: 11 }).map((_, i) => (
            <div key={i} style={{
              height: h, lineHeight: `${h}px`, textAlign: "center", fontFamily: "Display", fontSize: size,
              backgroundImage: GOLD, WebkitBackgroundClip: "text", color: "transparent",
            }}>{i % 10}</div>
          ))}
        </div>
      </div>
    );
  };

export const Scene2: React.FC<{ t: number }> = ({ t }) => {
  const label = "GESCHÄTZTE BEUTE";
  const typed = Math.floor(lin(t, T.geschaetzt, T.geschaetzt + 0.6, 0, label.length, Easing.linear));
  const show = lin(t, T.zehn - 0.1, T.zehn + 0.15);
  const euro = usePop(T.euro);
  const boom = lin(t, T.euro, T.euro + 0.4, 1, 0, Easing.out(Easing.quad));
  const digits = "10000000".split("").map(Number);
  const size = 124;
  let di = 0;
  const parts = "10.000.000".split("");
  return (
    <AbsoluteFill>
      <Plate src="geld.jpg" t={t} a={T.cut1} b={T.cut2} z0={1.18} z1={1.06} />
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 48%, rgba(255,200,60,${0.28 * boom}) 0%, rgba(0,0,0,0) 60%)` }} />
      <div style={{
        position: "absolute", top: 640, left: 0, right: 0, textAlign: "center",
        fontFamily: "Mono", fontSize: 46, letterSpacing: 8, color: "#F5F0E6",
        textShadow: "0 4px 20px rgba(0,0,0,.8)",
      }}>
        {label.slice(0, typed)}
        <span style={{ opacity: Math.floor(t * 4) % 2 ? 1 : 0.2, color: "#FFD34D" }}>▌</span>
      </div>
      <div style={{
        position: "absolute", top: 760, left: 0, right: 0, display: "flex", justifyContent: "center", alignItems: "flex-end",
        opacity: show, transform: `scale(${1 + 0.12 * boom})`,
        filter: "drop-shadow(0 16px 40px rgba(0,0,0,.75))",
      }}>
        {parts.map((ch, i) => {
          if (ch === ".") {
            return <div key={i} style={{ fontFamily: "Display", fontSize: size, lineHeight: `${size * 1.05}px`, backgroundImage: GOLD, WebkitBackgroundClip: "text", color: "transparent", width: size * 0.28, textAlign: "center" }}>.</div>;
          }
          const k = di++;
          return <DigitRoll key={i} t={t} digit={digits[k]} start={T.zehn - 0.1} land={T.zehn + 0.12 + k * 0.075} size={size} />;
        })}
        <div style={{
          fontFamily: "Display", fontSize: size, lineHeight: `${size * 1.05}px`, marginLeft: 18,
          backgroundImage: GOLD, WebkitBackgroundClip: "text", color: "transparent",
          transform: `scale(${t < T.euro ? 0 : interpolate(euro, [0, 1], [2.4, 1])})`,
        }}>€</div>
      </div>
      {/* fallende Scheine */}
      {t > T.euro && Array.from({ length: 28 }).map((_, i) => {
        const d = t - T.euro - random(`d${i}`) * 0.25;
        if (d < 0) return null;
        const x = 60 + random(`x${i}`) * 960;
        const y = -120 + d * (700 + random(`v${i}`) * 600);
        const rot = random(`r${i}`) * 360 + d * (180 + random(`w${i}`) * 300);
        return (
          <div key={i} style={{
            position: "absolute", left: x, top: y, width: 120, height: 62, borderRadius: 6,
            background: random(`c${i}`) > 0.5 ? "linear-gradient(135deg,#9BD18B,#4E8F55)" : "linear-gradient(135deg,#E8C98A,#B98A3E)",
            border: "2px solid rgba(255,255,255,.35)", transform: `rotate(${rot}deg) rotateX(${d * 400}deg)`,
            boxShadow: "0 8px 18px rgba(0,0,0,.4)",
          }} />
        );
      })}
    </AbsoluteFill>
  );
};

/* ---------------- Szene 3: Rein. Raus. Weg. ---------------- */

const Slam: React.FC<{ t: number; at: number; text: string; top: number; color: string; glitch: number; out: number }> =
  ({ t, at, text, top, color, glitch, out }) => {
    const p = usePop(at, { damping: 13, stiffness: 240, mass: 0.6 });
    if (t < at) return null;
    const style: React.CSSProperties = {
      position: "absolute", left: 100, top, fontFamily: "Display", fontSize: 230, lineHeight: 1,
      letterSpacing: interpolate(out, [0, 1], [-4, 40]),
    };
    const base = `translateX(${(1 - p) * 320}px) scale(${interpolate(p, [0, 1], [1.4, 1])}) skewX(${(1 - p) * -14}deg)`;
    const f = Math.floor(t * FPS);
    const jx = glitch > 0 ? (random(`gx${f}${text}`) - 0.5) * 60 * glitch : 0;
    const op = 1 - out;
    const blur = out * 14;
    return (
      <>
        {glitch > 0 && (
          <>
            <div style={{ ...style, color: "#FF2A55", opacity: 0.8 * op, mixBlendMode: "screen", transform: `${base} translateX(${-14 * glitch + jx}px)` }}>{text}</div>
            <div style={{ ...style, color: "#2AE5FF", opacity: 0.8 * op, mixBlendMode: "screen", transform: `${base} translateX(${14 * glitch - jx}px)` }}>{text}</div>
          </>
        )}
        <div style={{
          ...style, color, opacity: op, filter: `blur(${blur}px)`, transform: `${base} translateX(${jx * 0.5}px)`,
          textShadow: "0 16px 50px rgba(0,0,0,.8)",
          clipPath: glitch > 0 ? `inset(${random(`ci${f}${text}`) * 40}% 0 ${random(`cb${f}${text}`) * 30}% 0)` : undefined,
        }}>{text}</div>
      </>
    );
  };

export const Scene3: React.FC<{ t: number }> = ({ t }) => {
  const glitch = t > T.glitch && t < T.glitch + 0.3 ? 1 - (t - T.glitch) / 0.3 : 0;
  const out = lin(t, T.glitch + 0.25, T.glitch + 0.7, 0, 1, Easing.in(Easing.quad));
  return (
    <AbsoluteFill>
      <Plate src="insider.jpg" t={t} a={T.cut2} b={10} z0={1.0} z1={1.12} filter="grayscale(.55) brightness(.7) contrast(1.1)" />
      <Slam t={t} at={T.rein} text="REIN." top={640} color="#F5F5F5" glitch={glitch} out={out} />
      <Slam t={t} at={T.raus} text="RAUS." top={870} color="#F5F5F5" glitch={glitch} out={out} />
      <Slam t={t} at={T.weg} text="WEG." top={1100} color={ORANGE} glitch={glitch} out={out} />
      <AbsoluteFill style={{ background: "#000", opacity: lin(t, 9.6, 10, 0, 0.85) }} />
    </AbsoluteFill>
  );
};

/* ---------------- Gesamt ---------------- */

export const TunnelTest: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  // Whip-Pan zwischen Szene 1 und 2
  const out1 = lin(t, T.cut1 - 0.12, T.cut1, 0, 1, Easing.in(Easing.cubic));
  const in2 = lin(t, T.cut1, T.cut1 + 0.16, 1, 0, Easing.out(Easing.cubic));
  const flash = Math.max(
    lin(t, T.w45, T.w45 + 0.12, 0.7, 0, Easing.linear) * (t >= T.w45 ? 1 : 0),
    lin(t, T.cut2, T.cut2 + 0.1, 0.9, 0, Easing.linear) * (t >= T.cut2 ? 1 : 0),
    lin(t, T.euro, T.euro + 0.1, 0.45, 0, Easing.linear) * (t >= T.euro ? 1 : 0),
  );
  const kicker = lin(t, 0.1, 0.45);
  const gx = Math.floor(frame * 7) % 200;
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <Audio src={staticFile("audio.wav")} />
      <AbsoluteFill style={{ transform: shakeAt(t) }}>
        {t < T.cut1 && (
          <AbsoluteFill style={{ transform: `translateX(${-out1 * 1080}px)`, filter: `blur(${out1 * 18}px)` }}>
            <Scene1 t={t} />
          </AbsoluteFill>
        )}
        {t >= T.cut1 && t < T.cut2 && (
          <AbsoluteFill style={{ transform: `translateX(${in2 * 1080}px)`, filter: `blur(${in2 * 18}px)` }}>
            <Scene2 t={t} />
          </AbsoluteFill>
        )}
        {t >= T.cut2 && <Scene3 t={t} />}
      </AbsoluteFill>
      {/* Kopfzeile */}
      <div style={{
        position: "absolute", top: 230, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 14,
        opacity: kicker * lin(t, 9.4, 9.9, 1, 0), transform: `translateY(${(1 - kicker) * -40}px)`,
      }}>
        <div style={{ fontFamily: "Body", fontSize: 38, letterSpacing: 6, color: "#fff", background: RED, padding: "8px 24px", borderRadius: 10 }}>
          WAHRE GESCHICHTE
        </div>
        <div style={{ fontFamily: "Mono", fontSize: 30, letterSpacing: 6, color: "#D8DEE6", textShadow: "0 2px 10px #000" }}>
          BERLIN · 2013
        </div>
      </div>
      <AbsoluteFill style={{ background: "#fff", opacity: flash, pointerEvents: "none" }} />
      {/* Vignette + Körnung */}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,.55) 100%)" }} />
      <AbsoluteFill style={{
        backgroundImage: `url(${staticFile("grain.png")})`, backgroundSize: "540px 540px",
        backgroundPosition: `${gx}px ${(gx * 3) % 200}px`, opacity: 0.09, mixBlendMode: "overlay",
      }} />
    </AbsoluteFill>
  );
};
