import type { CSSProperties, ReactNode } from "react";
import { useBuehne } from "../buehne";
import { AB, BEISPIEL, WORT } from "../film";
import { ankommen, anteil, fahren, fallen, F, gerade, misch, SCHATTEN, SCHRIFT, sichtbar, type Punkt2 } from "../marke";
import { Blatt, Rechnungsblatt } from "../teile/Belege";
import { Punkt } from "../teile/Punkt";
import { punktInDerApp } from "./2-Ablauf";

/**
 * Drei Belege, ein Weg: Der Punkt läuft von der Freigabe über die geleisteten Stunden zur Rechnung,
 * auf der sie fehlen. Alle Texte stehen wörtlich in public/beispiele/kita.
 */
const QUER = { linie: 172, spalten: [88, 680, 1272], breite: 560, gross: [1.55, 1.18, 1] };
/** hoehen: ein Beleg groß und in seiner Zeile der Übersicht. */
const HOCH = { linie: 104, reihen: [296, 620, 944], breite: 800, links: 164, hoehen: [[602, 230], [485, 251]] as const };

const Z = BEISPIEL;

const STATIONEN = [
  { datum: "21. Oktober", titel: "Freigegeben", ab: Z.zurMail },
  { datum: "26. und 27. Oktober", titel: "Geleistet", ab: Z.zuStunden },
  { datum: "17. Dezember", titel: "Nicht berechnet", ab: Z.zurRechnung },
];

const station = (hoch: boolean, i: number): Punkt2 => (hoch ? { x: HOCH.linie, y: HOCH.reihen[i]! + 26 } : { x: QUER.spalten[i]! + 20, y: QUER.linie });
/** Wo der Punkt in der leeren Rechnungszeile liegen bleibt. */
const luecke = (hoch: boolean): Punkt2 => (hoch ? { x: 222, y: 1166 } : { x: 1322, y: 712 });

export function punktImBeispiel(t: number, hoch: boolean): Punkt2 & { r: number } {
  const app = punktInDerApp(hoch);
  const gross = hoch ? { x: 118, y: 700, r: 46 } : { x: 210, y: 470, r: 46 };
  const ruhe = hoch ? 24 : 22;
  const a = anteil(t, Z.ab + 0.1, Z.ab + 0.85, fahren);
  let p = { x: misch(app.x, gross.x, a), y: misch(app.y, gross.y, a), r: misch(app.r, gross.r, a) };
  const weiter = (ab: number, dauer: number, ziel: Punkt2, r: number) => {
    const x = anteil(t, ab - dauer, ab, fahren);
    p = { x: misch(p.x, ziel.x, x), y: misch(p.y, ziel.y, x), r: misch(p.r, r, x) };
  };
  weiter(Z.zurMail, 0.6, station(hoch, 0), ruhe);
  weiter(Z.zuStunden, 0.6, station(hoch, 1), ruhe);
  weiter(Z.zurRechnung, 0.6, station(hoch, 2), ruhe);
  const f = anteil(t, Z.faellt + 0.1, Z.faellt + 0.5, fallen);
  const l = luecke(hoch);
  return { x: misch(p.x, l.x, anteil(t, Z.faellt + 0.1, Z.faellt + 0.5, gerade)), y: misch(p.y, l.y, f), r: misch(p.r, hoch ? 17 : 15, f) };
}

export function Beispiel() {
  const { t, hoch } = useBuehne();
  if (t < Z.ab || t > Z.ende) return null;
  const p = punktImBeispiel(t, hoch);
  const abgang = anteil(t, Z.ende - 0.5, Z.ende - 0.08, gerade);
  const frage = Math.min(anteil(t, 35.1, 35.5), 1 - anteil(t, 36.3, 36.55, gerade));
  const linieBis = hoch ? misch(HOCH.reihen[0]! + 26, HOCH.reihen[2]! + 26, fortschritt(t)) : misch(QUER.spalten[0]! + 20, QUER.spalten[2]! + 20, fortschritt(t));
  const linieDa = anteil(t, Z.zurMail - 0.1, Z.zurMail + 0.3, gerade) * (1 - abgang);

  return (
    <div style={{ position: "absolute", inset: 0, fontFamily: SCHRIFT, color: F.tinte }}>
      {/* Der Hinweis aus der App, groß */}
      <div style={{ position: "absolute", left: hoch ? 200 : 296, top: hoch ? 700 : 470, transform: `translateY(-50%) translateX(${(1 - frage) * 30}px)`, opacity: frage, whiteSpace: "nowrap" }}>
        <div style={{ fontSize: hoch ? 92 : 104, fontWeight: 800, letterSpacing: "-0.025em", lineHeight: 1.04 }}>
          11 Stunden
          {hoch ? <br /> : " "}
          nicht berechnet
        </div>
        <div style={{ fontSize: hoch ? 46 : 46, fontWeight: 500, color: F.tinte2, marginTop: 18 }}>Einer von vier Hinweisen</div>
      </div>

      {linieDa > 0 && (
        <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} opacity={linieDa}>
          {hoch ? <line x1={HOCH.linie} x2={HOCH.linie} y1={HOCH.reihen[0]! + 26} y2={HOCH.reihen[2]! + 26} stroke={F.linieStark} strokeWidth={4} /> : <line x1={0} x2={1920} y1={QUER.linie} y2={QUER.linie} stroke={F.linieStark} strokeWidth={4} />}
          {hoch ? <line x1={HOCH.linie} x2={HOCH.linie} y1={HOCH.reihen[0]! + 26} y2={linieBis} stroke={F.orange} strokeWidth={6} strokeLinecap="round" /> : <line x1={QUER.spalten[0]! + 20} x2={linieBis} y1={QUER.linie} y2={QUER.linie} stroke={F.orange} strokeWidth={6} strokeLinecap="round" />}
          {STATIONEN.map((s, i) => {
            const o = station(hoch, i);
            return <circle key={i} cx={o.x} cy={o.y} r={t >= s.ab ? 13 : 11} fill={t >= s.ab ? F.orange : F.seite} stroke={t >= s.ab ? F.orange : F.linieStark} strokeWidth={4} />;
          })}
        </svg>
      )}

      {STATIONEN.map((s, i) => {
        const da = anteil(t, s.ab - 0.15, s.ab + 0.55);
        if (da <= 0) return null;
        const beleg = [<Mail key="m" t={t} hoch={hoch} />, <Stunden key="s" t={t} hoch={hoch} />, <Rechnung key="r" t={t} hoch={hoch} />][i];
        const stil: CSSProperties = { position: "absolute", opacity: da * (1 - abgang), transform: `translateY(${(1 - da) * 50 - abgang * 26}px)` };
        // Quer steht der neueste Beleg groß da und rückt beiseite, sobald der nächste kommt.
        const naechste = STATIONEN[i + 1];
        const massstab = misch(QUER.gross[i]!, 1, naechste ? anteil(t, naechste.ab - 0.6, naechste.ab, fahren) : 0);
        return hoch ? (
          <div key={i} style={{ ...stil, left: HOCH.links, top: HOCH.reihen[i]!, width: HOCH.breite }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", lineHeight: 1, height: 54 }}>
              <span style={{ fontSize: 50, fontWeight: 800, letterSpacing: "-0.018em" }}>{s.titel}</span>
              <span style={{ fontSize: 34, fontWeight: 600, color: F.tinte2 }}>{s.datum}</span>
            </div>
            <div style={{ marginTop: 10 }}>{i === 2 ? beleg : <Faltblatt zu={anteil(t, naechste!.ab - 0.6, naechste!.ab - 0.05, fahren)} hoehen={HOCH.hoehen[i]!} gross={i === 0 ? <Mail t={t} hoch solo /> : <Stunden t={t} hoch solo />} klein={beleg} />}</div>
          </div>
        ) : (
          <div key={i} style={{ ...stil, left: QUER.spalten[i]!, top: QUER.linie + 30, width: QUER.breite * massstab }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", lineHeight: 1 }}>
              <span style={{ fontSize: 50, fontWeight: 800, letterSpacing: "-0.018em" }}>{s.titel}</span>
              <span style={{ fontSize: 30, fontWeight: 600, color: F.tinte2 }}>{s.datum}</span>
            </div>
            <div style={{ marginTop: 30, transform: `scale(${massstab})`, transformOrigin: "0 0", width: QUER.breite }}>{beleg}</div>
          </div>
        );
      })}

      {t < Z.ende - 0.1 && <Punkt x={p.x} y={p.y} r={p.r} wellen={[...[Z.zurMail, Z.zuStunden, Z.zurRechnung].map((w) => anteil(t, w - 0.03, w + 0.8, ankommen)), anteil(t, Z.faellt + 0.5, Z.faellt + 1.4, ankommen), anteil(t, 35.0, 36.0, ankommen)]} />}
    </div>
  );
}

const fortschritt = (t: number) => anteil(t, Z.zuStunden - 0.6, Z.zuStunden, fahren) / 2 + anteil(t, Z.zurRechnung - 0.6, Z.zurRechnung, fahren) / 2;

/** Im Hochformat steht ein Beleg erst groß da. Sobald der nächste kommt, faltet er sich auf seine Zeile in der Übersicht. */
function Faltblatt({ zu, hoehen, gross, klein }: { zu: number; hoehen: readonly [number, number]; gross: ReactNode; klein: ReactNode }) {
  const lage: CSSProperties = { position: "absolute", left: 0, top: 0 };
  return (
    <div style={{ position: "relative", width: HOCH.breite, height: misch(hoehen[0], hoehen[1], zu), background: F.weiss, borderRadius: misch(18, 10, zu), boxShadow: SCHATTEN.papier, overflow: "hidden" }}>
      {zu < 0.55 && <div style={{ ...lage, opacity: 1 - zu / 0.55, transform: `scale(${misch(1, 0.8, zu)})`, transformOrigin: "0 0" }}>{gross}</div>}
      {zu > 0.4 && <div style={{ ...lage, opacity: (zu - 0.4) / 0.6 }}>{klein}</div>}
    </div>
  );
}

/** Textmarker, der sich von links nach rechts über die Worte zieht. */
function Marker({ auf, children }: { auf: number; children: ReactNode }) {
  return <span style={{ backgroundImage: "linear-gradient(#ffd9ad, #ffd9ad)", backgroundRepeat: "no-repeat", backgroundSize: `${auf * 100}% 88%`, backgroundPosition: "0 60%", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone", padding: "0 .12em", margin: "0 -.12em", borderRadius: 4 }}>{children}</span>;
}

function Mail({ t, hoch, solo = false }: { t: number; hoch: boolean; solo?: boolean }) {
  const groesse = solo ? 64 : hoch ? 34 : 31;
  const freigabe = anteil(t, WORT.zusaetzlich - 0.1, WORT.zusaetzlich + 1.1, gerade);
  const basis = anteil(t, WORT.stundenbasis - 0.05, WORT.stundenbasis + 0.75, gerade);
  return (
    <Blatt breite={hoch ? HOCH.breite : QUER.breite} groesse={groesse} polster={solo ? "34px 44px 40px" : hoch ? "20px 34px 22px" : undefined} stil={{ lineHeight: 1.36 }}>
      {!hoch && (
        <div style={{ fontSize: 25, color: F.tinte2, borderBottom: `2px solid ${F.linie}`, paddingBottom: 18, marginBottom: 20, lineHeight: 1.45 }}>
          <div>
            Von: <b style={{ color: F.tinte }}>Petra Lang, Gemeinde Wolkenburg</b>
          </div>
          <div>
            Betreff: <b style={{ color: F.tinte }}>Kita: Spiegel und alte Leitung</b>
          </div>
        </div>
      )}
      {hoch && <div style={{ fontSize: solo ? 36 : 29, color: F.tinte2, marginBottom: solo ? 20 : 8, paddingBottom: solo ? 20 : 0, borderBottom: solo ? `2px solid ${F.linie}` : "none" }}>E-Mail von Petra Lang, Gemeinde Wolkenburg</div>}
      <Marker auf={freigabe}>Die alte Leitung hinter der Vorwand muss raus,</Marker> das können Sie <Marker auf={basis}>{hoch ? "auf Stundenbasis abrechnen." : <b>auf Stundenbasis abrechnen.</b>}</Marker> Hiermit freigegeben.
    </Blatt>
  );
}

function Stunden({ t, hoch, solo = false }: { t: number; hoch: boolean; solo?: boolean }) {
  const groesse = solo ? 46 : hoch ? 31 : 29;
  const summe = anteil(t, WORT.elf - 0.1, WORT.elf + 0.5, gerade);
  const zeilen: Array<[string, string, string]> = [
    ["26.10.2026", "Alte Leitung hinter Vorwand ausbauen", "6,5"],
    ["27.10.2026", "Leitung neu verlegen und abdrücken", "4,5"],
  ];
  return (
    <Blatt breite={hoch ? HOCH.breite : QUER.breite} groesse={groesse} polster={solo ? "26px 40px 24px" : hoch ? "18px 34px 14px" : undefined} stil={{ lineHeight: solo ? 1.2 : 1.32 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontSize: solo ? 36 : hoch ? 29 : 25, color: F.tinte2, marginBottom: solo ? 14 : hoch ? 6 : 16 }}>
        <span>{hoch ? "Stundennachweis, Regiearbeiten" : <b style={{ color: F.tinte, fontSize: 40, fontWeight: 800, letterSpacing: "-0.01em" }}>Stundennachweis</b>}</span>
        <span>Stunden</span>
      </div>
      {zeilen.map(([datum, text, stunden]) => (
        <div key={datum} style={{ display: "flex", justifyContent: "space-between", gap: 24, borderTop: `2px solid ${F.linie}`, padding: solo ? "15px 0" : hoch ? "7px 0" : "16px 0" }}>
          <span>
            {!hoch && <span style={{ display: "block", fontSize: 25, color: F.tinte2 }}>{datum}</span>}
            {text}
          </span>
          <span style={{ fontVariantNumeric: "tabular-nums", alignSelf: hoch ? "auto" : "flex-end" }}>{stunden}</span>
        </div>
      ))}
      <div style={{ display: "flex", justifyContent: "space-between", borderTop: `3px solid ${F.tinte}`, paddingTop: solo ? 14 : hoch ? 6 : 16, fontWeight: 800, fontSize: solo ? 62 : hoch ? 38 : 40, position: "relative" }}>
        <span style={{ position: "absolute", left: -12, right: -12, top: solo ? 10 : hoch ? 6 : 14, bottom: hoch ? -2 : -4, background: "#ffd9ad", borderRadius: 6, transform: `scaleX(${summe})`, transformOrigin: "0 50%" }} />
        <span style={{ position: "relative" }}>Summe</span>
        <span style={{ position: "relative" }}>11</span>
      </div>
    </Blatt>
  );
}

function Rechnung({ t, hoch }: { t: number; hoch: boolean }) {
  const auf = anteil(t, WORT.keine - 0.05, WORT.keine + 0.5);
  const puls = sichtbar(t, WORT.keine + 0.6, 48, 0.01, 0.01) > 0 ? ((t - WORT.keine - 0.6) % 1.1) / 1.1 : 0;
  return <Rechnungsblatt breite={hoch ? HOCH.breite : QUER.breite} groesse={hoch ? 30 : 24} luecke={auf} puls={puls} lueckeText={<span style={{ paddingLeft: hoch ? 60 : 44 }}>11 Stunden fehlen</span>} ab={hoch ? 4 : 0} knapp />;
}
