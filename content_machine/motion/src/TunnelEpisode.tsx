// Fakten-Story „Tunnelraub“ komplett im Motion-Graphics-Stil (64,6 s).
// Ton = fertige ElevenLabs-Folge (+ Zusatz-SFX), Timing = timeline_tunnel_full.json.
import React from "react";
import { AbsoluteFill, Audio, Easing, interpolate, random, staticFile, useCurrentFrame } from "remotion";
import TL from "../timeline_tunnel_full.json";
import PARTS from "../public/breakdown_fach/parts.json";
import { Scene1, Scene2, Scene3 } from "./TunnelTest";
import { C, FPS, Panel, Plate, Slam, Stamp, TypeLine, lin, loadFonts, shake, usePop } from "./kit/core";
import { BarCompare, CountUp, Donut, SlotNumber } from "./kit/Graph";
import { Cracks, DotGrid } from "./kit/Minimal";
import { MapRoute } from "./kit/MapRoute";
import { SpeechBubble, StickFigure } from "./kit/StickFigure";
import { Breakdown } from "./kit/Breakdown";

loadFonts();

type Shot = { plate: string; start: number; end: number; lines: { who: string; text: string; start: number; end: number; words: [string, number, number][] }[] };
const SH = (TL as any).shots as Shot[];
const POLL = (TL as any).poll_start as number;
export const EPISODE_SECONDS = 64.59;
const S = (i: number) => SH[i];
const W = (i: number, k: number) => SH[i].lines.flatMap((l) => l.words)[k][1]; // Startzeit des k-ten Worts in Shot i

const HITS = [
  0.56, 3.11, 6.095, 6.963, 7.83, 8.622, W(3, 2), W(4, 3), W(6, 6), W(7, 0), W(8, 1), W(8, 3), W(9, 1),
  W(10, 0), W(10, 1), W(10, 3), W(12, 3), W(12, 5), W(15, 4), W(16, 4), W(17, 4), W(19, 1),
];

/* ---------- Shot 3+4: Karte Berlin → Steglitz → Tiefgarage/Bank ---------- */
const BERLIN = "M380 420 C 620 260 1000 240 1300 330 S 1720 560 1700 900 S 1640 1500 1300 1660 S 620 1720 420 1450 S 160 700 380 420 Z";
const MapShots: React.FC<{ t: number }> = ({ t }) => {
  const a = S(3).start, b = S(4).end;
  const pinAt = W(3, 2);
  const tuer = W(4, 3), unten = W(4, 7), tg = W(4, 10);
  return (
    <AbsoluteFill>
      <Plate src={t < S(4).start ? "bank_nacht.jpg" : "tiefgarage.jpg"} t={t} a={a} b={b} dim={0.45} />
      <Panel t={t} at={a + 0.05} top={480} height={900}>
        <MapRoute t={t} at={a + 0.05} seed="berlin" outline={BERLIN}
          cams={[
            { t: a, x: 1000, y: 1000, zoom: 1 }, { t: pinAt - 0.1, x: 1000, y: 1000, zoom: 1 },
            { t: pinAt + 0.9, x: 640, y: 1360, zoom: 2.6 }, { t: S(4).start + 0.1, x: 640, y: 1360, zoom: 2.6 },
            { t: S(4).start + 0.9, x: 610, y: 1362, zoom: 6.5 },
          ]}
          pins={t < S(4).start + 0.5 ? [{ x: 640, y: 1360, label: "STEGLITZ", at: pinAt }] : []}
          blocks={[
            { x: 628, y: 1328, w: 74, h: 54, label: "BANK", at: S(4).start + 0.6, color: C.cyan },
            { x: 530, y: 1352, w: 58, h: 42, label: "TIEFGARAGE", at: tg, color: C.orange },
          ]}
          route={{ pts: [[575, 1372], [606, 1388], [650, 1366]], a: tg + 0.25, b: tg + 1.2, color: C.orange, dash: true }}
        />
      </Panel>
      {t < S(4).start && <Slam t={t} at={W(3, 3)} text="JANUAR 2013" top={1420} size={104} center color={C.white} />}
      {t >= S(4).start && (
        <>
          <Stamp t={t} at={tuer} text="NICHT DURCH DIE TÜR" top={1420} size={62} rot={-4} />
          {t > unten && (
            <div style={{ position: "absolute", top: 1530, left: 0, right: 0, textAlign: "center", fontFamily: "Display", fontSize: 86,
              color: C.orange, transform: `translateY(${(1 - lin(t, unten, unten + 0.3)) * 60}px)`, opacity: lin(t, unten, unten + 0.2),
              textShadow: "0 10px 30px rgba(0,0,0,.8)" }}>↓ VON UNTEN</div>
          )}
        </>
      )}
    </AbsoluteFill>
  );
};

/* ---------- Shot 5: Meter um Meter ---------- */
const TunnelShot: React.FC<{ t: number }> = ({ t }) => {
  const s = S(5);
  const steps = [[W(5, 1), 14], [W(5, 2), 27], [W(5, 4), 38], [s.end - 0.15, 45]];
  let m = 0;
  for (const [at, v] of steps) m = Math.max(m, lin(t, at - 0.05, at + 0.35, m, v as number, Easing.out(Easing.cubic)));
  const p = m / 45;
  return (
    <AbsoluteFill>
      <Plate src="tunnel.jpg" t={t} a={s.start} b={s.end} z0={1.02} z1={1.2} />
      <TypeLine t={t} at={W(5, 0)} dur={0.5} text="SIE GRABEN" top={520} />
      <div style={{ position: "absolute", top: 620, left: 0, right: 0, textAlign: "center", fontFamily: "Display", fontSize: 300,
        color: "#fff", lineHeight: 1, textShadow: "0 20px 60px rgba(0,0,0,.8)", opacity: lin(t, W(5, 1), W(5, 1) + 0.2) }}>
        {Math.round(m)}<span style={{ fontSize: 120, color: C.orange }}> m</span>
      </div>
      <div style={{ position: "absolute", top: 1010, left: 110, width: 860, height: 46, borderRadius: 23, background: "rgba(0,0,0,.6)",
        border: "3px solid rgba(255,255,255,.35)", overflow: "hidden", opacity: lin(t, W(5, 1), W(5, 1) + 0.2) }}>
        <div style={{ width: `${p * 100}%`, height: "100%", background: `linear-gradient(90deg,#B85A1E,${C.orange})`, boxShadow: `0 0 30px ${C.orange}` }} />
      </div>
      <div style={{ position: "absolute", top: 1070, left: 110, width: 860, display: "flex", justifyContent: "space-between",
        fontFamily: "Mono", fontSize: 28, color: C.grey, opacity: lin(t, W(5, 1), W(5, 1) + 0.2) }}>
        <span>TIEFGARAGE</span><span>TRESOR · 45 m</span>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- Shot 6: direkt darunter ---------- */
const BreakShot: React.FC<{ t: number }> = ({ t }) => {
  const s = S(6);
  const hit = W(6, 6);
  const p = lin(t, s.start + 0.1, W(6, 5), 0, 1, Easing.inOut(Easing.quad));
  const tipX = 80 + p * 520;
  return (
    <AbsoluteFill>
      <Plate src="durchbruch.jpg" t={t} a={s.start} b={s.end} z0={1.1} z1={1.0} dim={0.25} />
      <Panel t={t} at={s.start} top={560} height={760} border={C.orange}>
        <svg width={940} height={760}>
          <rect x={0} y={0} width={940} height={300} fill="#141C26" />
          <rect x={0} y={300} width={940} height={460} fill="#2A1E15" />
          <rect x={560} y={110} width={260} height={190} rx={10} fill={t > hit ? "rgba(255,59,48,.35)" : "rgba(89,200,255,.12)"} stroke={t > hit ? C.red : C.cyan} strokeWidth={5} />
          <text x={690} y={90} fill={t > hit ? C.red : C.cyan} fontFamily="Mono" fontSize={32} textAnchor="middle" letterSpacing={4}>TRESOR</text>
          <line x1={0} y1={300} x2={940} y2={300} stroke="#9FB3C8" strokeWidth={4} />
          <path d={`M0 470 L${tipX} 470`} stroke={C.orange} strokeWidth={70} strokeLinecap="round" opacity={0.35} />
          <path d={`M0 470 L${tipX} 470`} stroke={C.orange} strokeWidth={34} strokeLinecap="round" />
          {t > hit - 0.25 && (
            <path d={`M690 470 L690 ${470 - lin(t, hit - 0.25, hit, 0, 168)}`} stroke={C.orange} strokeWidth={34} strokeLinecap="round" />
          )}
          {t > hit && <Cracks t={t} at={hit} x={690} y={300} n={11} len={190} />}
          {t > hit && <circle cx={690} cy={300} r={20 + lin(t, hit, hit + 0.6) * 300} fill="none" stroke="#FFE2B8" strokeWidth={8 * (1 - lin(t, hit, hit + 0.6))} />}
        </svg>
      </Panel>
      <Slam t={t} at={W(6, 2)} text="… DIREKT" top={1380} size={110} center />
      <Slam t={t} at={hit} text="DARUNTER." top={1500} size={110} center color={C.orange} />
    </AbsoluteFill>
  );
};

/* ---------- Shot 7+8: 1.600 Fächer, fast 300 aufgebrochen ---------- */
const fmt = (n: number) => Math.round(n).toLocaleString("de-DE");
const FaecherShots: React.FC<{ t: number }> = ({ t }) => {
  const a = S(7).start, b = S(8).end;
  const durch = W(7, 0), gridAt = W(7, 1), num = W(7, 4);
  const fast = W(8, 1), auf = W(8, 3);
  const outDurch = lin(t, gridAt - 0.2, gridAt + 0.15);
  return (
    <AbsoluteFill>
      <Plate src={t < S(8).start ? "faecher.jpg" : "aufgebrochen.jpg"} t={t} a={a} b={b} dim={0.5} />
      {t < gridAt + 0.2 && <Slam t={t} at={durch} text="DURCHBRUCH." top={760} size={150} center color={C.orange} out={outDurch} />}
      {t > gridAt - 0.05 && (
        <>
          <Panel t={t} at={gridAt - 0.05} top={560} height={900} border={t > fast ? C.red : C.cyan}>
            <div style={{ position: "absolute", left: 40, top: 40 }}>
              <DotGrid t={t} at={gridAt} cols={40} rows={40} size={860} hlAt={fast} hlCount={294} hlDur={1.1} />
            </div>
          </Panel>
          <div style={{ position: "absolute", top: 1490, left: 0, right: 0, textAlign: "center", fontFamily: "Display",
            fontSize: 92, color: "#fff", textShadow: "0 10px 30px rgba(0,0,0,.85)", opacity: lin(t, num - 0.1, num + 0.1) }}>
            {t < fast - 0.1 ? (
              <>RUND {fmt(lin(t, num, num + 0.6, 0, 1600, Easing.out(Easing.cubic)))} <span style={{ fontSize: 46, fontFamily: "Mono" }}>FÄCHER</span></>
            ) : (
              <span style={{ color: C.red }}>FAST {fmt(lin(t, fast, fast + 1.1, 0, 300, Easing.inOut(Easing.quad)))} <span style={{ fontSize: 46, fontFamily: "Mono" }}>AUFGEBROCHEN</span></span>
            )}
          </div>
        </>
      )}
      <Stamp t={t} at={auf} text="AUFGEBROCHEN!" top={420} size={80} rot={-6} />
    </AbsoluteFill>
  );
};

/* ---------- Shot 9: Feuer ---------- */
const FireShot: React.FC<{ t: number }> = ({ t }) => {
  const s = S(9);
  const feuer = W(9, 1), spuren = W(9, 3), wisch = W(9, 5);
  const fpop = usePop(feuer);
  const flick = 0.75 + 0.25 * Math.sin(t * 47) * Math.sin(t * 13);
  const strike = lin(t, wisch, wisch + 0.35);
  return (
    <AbsoluteFill>
      <Plate src="feuer.jpg" t={t} a={s.start} b={s.end} z0={1.05} z1={1.18} />
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 70%, rgba(255,120,30,${0.25 * flick}) 0%, rgba(0,0,0,0) 65%)` }} />
      <TypeLine t={t} at={W(9, 0)} dur={0.25} text="DANN:" top={560} />
      {t > feuer && (
        <div style={{ position: "absolute", top: 650, left: 0, right: 0, textAlign: "center", fontFamily: "Display", fontSize: 240,
          color: "#FFD08A", textShadow: `0 0 ${40 * flick}px #FF6A00, 0 0 ${90 * flick}px #FF3B00, 0 12px 40px rgba(0,0,0,.8)`,
          transform: `scale(${interpolate(fpop, [0, 1], [1.6, 1])})` }}>FEUER.</div>
      )}
      {t > spuren && (
        <div style={{ position: "absolute", top: 1010, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: lin(t, spuren, spuren + 0.2) }}>
          <div style={{ position: "relative", fontFamily: "Display", fontSize: 120, color: "#fff", filter: `blur(${strike * 5}px)`,
            opacity: 1 - strike * 0.5, letterSpacing: strike * 14, textShadow: "0 10px 30px rgba(0,0,0,.85)" }}>
            SPUREN
            <div style={{ position: "absolute", left: -20, right: -20, top: "52%", height: 16, background: C.red, transformOrigin: "0 50%",
              transform: `scaleX(${strike}) rotate(-3deg)`, borderRadius: 8, filter: "none" }} />
          </div>
        </div>
      )}
      <TypeLine t={t} at={wisch} dur={0.4} text="VERWISCHT" top={1180} color={C.grey} />
    </AbsoluteFill>
  );
};

/* ---------- Rein. Raus. Weg. (Shot 10 / 16 / 18) ---------- */
const ReinRaus: React.FC<{ t: number; i: number; color: string; size?: number; top?: number; gapY?: number; outAt?: number; dim?: number }> =
  ({ t, i, color, size = 200, top = 600, gapY = 220, outAt, dim = 0.3 }) => {
    const ws = SH[i].lines[0].words.filter((w) => w[0] !== "…");
    const out = outAt ? lin(t, outAt, outAt + 0.4, 0, 1, Easing.in(Easing.quad)) : 0;
    return (
      <>
        {ws.slice(0, 3).map((w, k) => (
          <Slam key={k} t={t} at={w[1]} text={w[0].replace("…", "").toUpperCase()} top={top + k * gapY} size={size}
            color={k === 2 ? color : C.white} out={out} />
        ))}
      </>
    );
  };

/* ---------- Shot 11+12: 56 % vs 95 % ---------- */
const QuoteShots: React.FC<{ t: number }> = ({ t }) => {
  const a = S(11).start;
  const in12 = t >= S(12).start;
  return (
    <AbsoluteFill>
      <Plate src={in12 ? "geld.jpg" : "quote.jpg"} t={t} a={a} b={S(12).end} dim={0.55} />
      <Slam t={t} at={W(11, 0)} text="ABER:" top={470} size={110} center color={C.gold} out={lin(t, W(11, 1) - 0.1, W(11, 1) + 0.2)} />
      {!in12 && (
        <div style={{ position: "absolute", top: 560, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 30 }}>
          <Donut t={t} at={W(11, 2) - 0.1} pct={56} label="VERMIETET" color={C.cyan} size={560} />
        </div>
      )}
      {!in12 && <TypeLine t={t} at={W(11, 4)} dur={0.5} text="ALLER FÄCHER" top={1180} />}
      {in12 && (
        <>
          <TypeLine t={t} at={S(12).start + 0.1} dur={0.5} text="WIE VOLL WAREN DIE FÄCHER?" top={480} size={36} />
          <div style={{ position: "absolute", top: 600, left: 160 }}>
            <BarCompare t={t} width={760} height={680} bars={[
              { label: "ALLE", pct: 56, at: S(12).start + 0.15, color: C.cyan },
              { label: "AUFGEBROCHEN", pct: 95, at: W(12, 3) - 0.05, color: C.red },
            ]} />
          </div>
          <Stamp t={t} at={W(12, 5)} text="VOLL!" top={1500} size={90} rot={-5} />
        </>
      )}
    </AbsoluteFill>
  );
};

/* ---------- Shot 13: Glück oder Insider (Strichmännchen) ---------- */
const InsiderShot: React.FC<{ t: number }> = ({ t }) => {
  const s = S(13);
  const g = W(13, 0), ins = W(13, 3);
  return (
    <AbsoluteFill>
      <Plate src="insider.jpg" t={t} a={s.start} b={s.end} dim={0.55} filter="grayscale(.4)" />
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
        <StickFigure t={t} x={290} y={1560} scale={1.35} from="stand" to="shrug" at={g} enter={s.start} face="neutral" />
        <StickFigure t={t} x={790} y={1560} scale={1.35} from="stand" to="whisper" at={ins - 0.2} enter={s.start + 0.15} face="sly" flip accent="#2A1A12" color={C.orange} />
      </svg>
      <SpeechBubble t={t} at={g} text="GLÜCK?" x={80} y={700} w={420} size={80} tail="left" />
      <SpeechBubble t={t} at={ins} text="INSIDER-WISSEN?" x={470} y={540} w={540} size={64} tail="right" color="#1A0F08" ink={C.orange} />
      <Slam t={t} at={W(13, 2)} text="ODER" top={960} size={70} center color={C.gold} />
    </AbsoluteFill>
  );
};

/* ---------- Shot 14–16: Kundin ---------- */
const KundinShots: React.FC<{ t: number }> = ({ t }) => {
  const a = S(14).start;
  const ver = W(14, 0), nicht = W(14, 1), bank = W(14, 4), kampf = W(14, 6);
  const in15 = t >= S(15).start, in16 = t >= S(16).start;
  const mein = W(16, 3);
  return (
    <AbsoluteFill>
      <Plate src="kundin.jpg" t={t} a={a} b={S(16).end} z0={1.02} z1={1.2} dim={in16 ? 0.55 : 0.3} />
      {!in15 && (
        <>
          <Slam t={t} at={ver} text="VERSICHERT?" top={520} size={130} center />
          <Stamp t={t} at={bank - 0.1} text="NICHT VON DER BANK" top={720} size={64} rot={-5} />
          {t > kampf - 0.1 && (
            <div style={{ position: "absolute", top: 930, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: lin(t, kampf - 0.1, kampf + 0.1) }}>
              <div style={{ position: "relative", width: 300, height: 300 }}>
                {Array.from({ length: 6 }).map((_, k) => {
                  const fl = lin(t, kampf + k * 0.18, kampf + k * 0.18 + 0.3);
                  return (
                    <div key={k} style={{ position: "absolute", inset: 0, background: "#F5F0E6", borderRadius: 18, border: "5px solid #222",
                      transformOrigin: "50% 0%", transform: `rotateX(${fl * 110}deg) rotate(${(random(`cal${k}`) - 0.5) * 6}deg)`,
                      opacity: 1 - fl * 0.9, zIndex: 10 - k, display: "flex", alignItems: "center", justifyContent: "center",
                      fontFamily: "Display", fontSize: 120, color: "#222", boxShadow: "0 10px 30px rgba(0,0,0,.5)" }}>
                      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 60, background: C.red, borderRadius: "14px 14px 0 0" }} />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <TypeLine t={t} at={kampf} dur={0.6} text="LANGER KAMPF UMS GELD" top={1290} size={40} />
        </>
      )}
      {in15 && !in16 && (
        <SpeechBubble t={t} at={W(15, 0)} text="UND WER ZAHLT MIR DAS?!" x={90} y={560} w={900} size={92} tail="right" shout />
      )}
      {in16 && (
        <>
          <ReinRaus t={t} i={16} color="#B98CFF" size={96} top={430} gapY={104} />
          <Breakdown t={t} at={mein - 0.25} dur={1.3} folder="breakdown_fach" frames={(PARTS as any).frames} track={(PARTS as any).parts}
            x={170} y={760} size={740} labels={[
              { part: "Tuer", text: "TÜR", at: mein + 0.15, dx: 150, dy: -40 },
              { part: "Schloss", text: "SCHLOSS", at: mein + 0.3, dx: 60, dy: -110, color: C.gold },
              { part: "Kassette", text: "KASSETTE: LEER", at: W(16, 5), dx: 230, dy: -10, color: C.red },
            ]} />
          <Slam t={t} at={mein} text="MEIN FACH AUCH." top={1570} size={76} center color="#B98CFF" />
        </>
      )}
    </AbsoluteFill>
  );
};

/* ---------- Shot 17: Gefasst: 0 ---------- */
const PolizeiShot: React.FC<{ t: number }> = ({ t }) => {
  const s = S(17);
  const nie = W(17, 4);
  const sweep = Math.sin((t - s.start) * 3) * 35;
  return (
    <AbsoluteFill>
      <Plate src="polizei.jpg" t={t} a={s.start} b={s.end} dim={0.35} />
      <AbsoluteFill style={{ background: `conic-gradient(from ${180 + sweep}deg at 50% -10%, rgba(255,255,255,0) 0deg, rgba(200,230,255,.14) 12deg, rgba(255,255,255,0) 24deg)` }} />
      <TypeLine t={t} at={W(17, 0)} dur={0.4} text="FESTNAHMEN" top={600} />
      <div style={{ position: "absolute", top: 690, left: 0, right: 0 }}>
        <SlotNumber t={t} at={W(17, 1)} value="0" size={420} step={0} gradient={`linear-gradient(180deg,#fff,#FF8A80)`} />
      </div>
      <Stamp t={t} at={nie} text="NIEMAND" top={1240} size={96} rot={-4} />
    </AbsoluteFill>
  );
};

/* ---------- Shot 18+19: Ermittler ---------- */
const ErmittlerShots: React.FC<{ t: number }> = ({ t }) => {
  const a = S(18).start;
  const ws = S(18).lines[0].words.filter((w) => w[0] !== "…");
  const bis = W(19, 0);
  return (
    <AbsoluteFill>
      <Plate src="ermittler.jpg" t={t} a={a} b={S(19).end} z0={1.0} z1={1.15} dim={0.35} />
      {t < bis && ws.map((w, k) => (
        <TypeLine key={k} t={t} at={w[1]} dur={0.35} text={w[0].replace("…", "").toUpperCase() + (k === 2 ? " …" : "")} top={640 + k * 110} size={64} color={k === 2 ? C.cyan : "#E8EEF5"} />
      ))}
      <Slam t={t} at={bis} text="BIS HEUTE." top={700} size={170} center />
      <Stamp t={t} at={W(19, 1) + 0.15} text="UNGELÖST SEIT 2013" top={960} size={66} rot={-4} />
    </AbsoluteFill>
  );
};

/* ---------- Umfrage ---------- */
const PollShot: React.FC<{ t: number }> = ({ t }) => {
  const a = POLL;
  const btn = (txt: string, letter: string, col: string, at: number) => {
    const p = usePop(at);
    return (
      <div style={{ width: 860, height: 150, borderRadius: 30, background: col, display: "flex", alignItems: "center", gap: 30, padding: "0 34px",
        boxShadow: "0 18px 40px rgba(0,0,0,.5)", border: "5px solid rgba(255,255,255,.35)",
        transform: `translateX(${(1 - p) * (letter === "A" ? -1100 : 1100)}px)` }}>
        <div style={{ width: 96, height: 96, borderRadius: 48, background: "#fff", color: col, fontFamily: "Display", fontSize: 60,
          display: "flex", alignItems: "center", justifyContent: "center" }}>{letter}</div>
        <div style={{ flex: 1, textAlign: "center", fontFamily: "Display", fontSize: 76, color: "#fff", marginRight: 96 }}>{txt}</div>
      </div>
    );
  };
  const pulse = 1 + Math.sin(t * 6) * 0.02;
  return (
    <AbsoluteFill>
      <Plate src="ermittler.jpg" t={t} a={a} b={EPISODE_SECONDS} dim={0.62} filter="blur(14px)" />
      <Slam t={t} at={a + 0.05} text="INSIDER ODER GLÜCK?" top={500} size={84} center />
      <div style={{ position: "absolute", top: 700, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 34, transform: `scale(${pulse})` }}>
        {btn("INSIDER", "A", "#2F6BFF", a + 0.25)}
        <div style={{ fontFamily: "Display", fontSize: 62, color: C.gold, opacity: lin(t, a + 0.4, a + 0.6) }}>ODER</div>
        {btn("GLÜCK", "B", "#E5352B", a + 0.45)}
      </div>
      <TypeLine t={t} at={a + 0.8} dur={0.7} text="SCHREIB'S IN DIE KOMMENTARE" top={1260} size={38} />
      <TypeLine t={t} at={a + 2.6} dur={0.9} text="WELCHER FALL ALS NÄCHSTES?" top={1350} size={38} color={C.gold} />
    </AbsoluteFill>
  );
};

/* ---------- Untertitel (aktives Wort gelb) ---------- */
const Captions: React.FC<{ t: number }> = ({ t }) => {
  const line = SH.flatMap((s) => s.lines).find((l) => t >= l.start - 0.05 && t <= l.end + 0.15);
  if (!line) return null;
  return (
    <div style={{ position: "absolute", top: 1680, left: 90, right: 90, textAlign: "center", fontFamily: "Body", fontSize: 44, lineHeight: 1.25,
      color: "#fff", textShadow: "0 0 6px #000, 0 3px 10px #000, 0 0 2px #000" }}>
      {line.text.split(" ").map((w, k) => {
        const tw = line.words[k];
        const on = tw && t >= tw[1] && t < (line.words[k + 1]?.[1] ?? line.end + 0.2);
        return <span key={k} style={{ color: on ? C.gold : "#fff" }}>{w} </span>;
      })}
    </div>
  );
};

/* ---------- Gesamt ---------- */
export const TunnelEpisode: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const cuts = [...SH.slice(3).map((s) => s.start), POLL];
  const early = [0.56, S(2).start, 6.095].map((c) => (t >= c ? lin(t, c, c + 0.12, c === 6.095 ? 0.45 : 0.7, 0, Easing.linear) : 0));
  const flash = Math.max(0, ...early, ...cuts.map((c) => (t >= c ? lin(t, c, c + 0.09, 0.35, 0, Easing.linear) : 0)));
  let scene: React.ReactNode;
  if (t < S(0).end) scene = <Scene1 t={t} />;
  else if (t < S(1).end) scene = <Scene2 t={t} />;
  else if (t < S(2).end) scene = <Scene3 t={t} />;
  else if (t < S(5).start) scene = <MapShots t={t} />;
  else if (t < S(6).start) scene = <TunnelShot t={t} />;
  else if (t < S(7).start) scene = <BreakShot t={t} />;
  else if (t < S(9).start) scene = <FaecherShots t={t} />;
  else if (t < S(10).start) scene = <FireShot t={t} />;
  else if (t < S(11).start) scene = (
    <AbsoluteFill>
      <Plate src="taeter_tunnel.jpg" t={t} a={S(10).start} b={S(10).end} dim={0.35} filter="grayscale(.5)" />
      <ReinRaus t={t} i={10} color={C.orange} outAt={S(10).end - 0.5} />
    </AbsoluteFill>
  );
  else if (t < S(13).start) scene = <QuoteShots t={t} />;
  else if (t < S(14).start) scene = <InsiderShot t={t} />;
  else if (t < S(17).start) scene = <KundinShots t={t} />;
  else if (t < S(18).start) scene = <PolizeiShot t={t} />;
  else if (t < POLL) scene = <ErmittlerShots t={t} />;
  else scene = <PollShot t={t} />;
  const kicker = lin(t, 0.1, 0.45) * lin(t, S(3).end - 0.4, S(3).end, 1, 0);
  const gx = Math.floor(frame * 7) % 200;
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <Audio src={staticFile("episode_audio.wav")} />
      <AbsoluteFill style={{ transform: shake(t, HITS) }}>{scene}</AbsoluteFill>
      {t >= S(2).end && t < POLL && <Captions t={t} />}
      {/* Kopfzeile (Szene 1–3 bringt sie im Test selbst nicht mit → hier global) */}
      <div style={{ position: "absolute", top: 230, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 14,
        opacity: kicker, transform: `translateY(${(1 - lin(t, 0.1, 0.45)) * -40}px)` }}>
        <div style={{ display: "flex", gap: 14 }}>
          <div style={{ fontFamily: "Body", fontSize: 38, letterSpacing: 6, color: "#fff", background: C.red, padding: "8px 24px", borderRadius: 10 }}>WAHRE GESCHICHTE</div>
          <div style={{ fontFamily: "Body", fontSize: 38, letterSpacing: 4, color: "#111", background: "#fff", padding: "8px 18px", borderRadius: 10 }}>TEIL 1</div>
        </div>
        <div style={{ fontFamily: "Mono", fontSize: 30, letterSpacing: 6, color: "#D8DEE6", textShadow: "0 2px 10px #000" }}>BERLIN · 2013</div>
      </div>
      <AbsoluteFill style={{ background: "#fff", opacity: flash }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,.55) 100%)" }} />
      <AbsoluteFill style={{ backgroundImage: `url(${staticFile("grain.png")})`, backgroundSize: "540px 540px",
        backgroundPosition: `${gx}px ${(gx * 3) % 200}px`, opacity: 0.09, mixBlendMode: "overlay" }} />
    </AbsoluteFill>
  );
};
