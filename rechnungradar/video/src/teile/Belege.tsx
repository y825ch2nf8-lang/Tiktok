import type { CSSProperties, ReactNode } from "react";
import { F, SCHATTEN, SCHRIFT } from "../marke";

/** Ein Blatt Papier. Alles darin richtet sich nach der Schriftgröße. */
export function Blatt({ breite, groesse, polster, children, stil }: { breite: number; groesse: number; polster?: string; children: ReactNode; stil?: CSSProperties }) {
  return (
    <div style={{ width: breite, boxSizing: "border-box", padding: polster ?? `${groesse * 1.35}px ${groesse * 1.5}px ${groesse * 1.3}px`, background: F.weiss, borderRadius: groesse * 0.3, boxShadow: SCHATTEN.papier, border: `1px solid ${F.linie}`, fontFamily: SCHRIFT, fontSize: groesse, lineHeight: 1.35, color: F.tinte, ...stil }}>{children}</div>
  );
}

/** Die Positionen der Beispielrechnung RE-2026-211, wörtlich aus public/beispiele/kita. */
const POSITIONEN: Array<[string, string]> = [
  ["Sanitärtrennwände demontiert und entsorgt", "780,00 €"],
  ["Kinder-WC geliefert und montiert", "3.450,00 €"],
  ["Waschrinne mit vier Armaturen", "2.960,00 €"],
  ["Wandfliesen verlegt 20x20", "2.584,00 €"],
  ["Bodenfliesen rutschhemmend R10 verlegt", "1.896,00 €"],
];

/**
 * Die Schlussrechnung. zeilen füllt sie von oben nach unten (0 bis 6, die letzte ist die Summe).
 * luecke öffnet zwischen letzter Position und Summe die Stelle, an der etwas fehlt.
 * ab lässt die ersten Positionen weg, knapp bricht lange Positionen um und spart Platz.
 */
export function Rechnungsblatt({ breite, groesse, zeilen = 6, luecke = 0, lueckeText, puls = 0, ab = 0, knapp = false, stil }: { breite: number; groesse: number; zeilen?: number; luecke?: number; lueckeText?: ReactNode; puls?: number; ab?: number; knapp?: boolean; stil?: CSSProperties }) {
  const zeigen = (i: number) => Math.max(0, Math.min(1, zeilen - i));
  const zeile: CSSProperties = { display: "flex", justifyContent: "space-between", gap: groesse * (knapp ? 0.6 : 1), padding: `${groesse * (knapp ? 0.3 : 0.42)}px 0`, fontVariantNumeric: "tabular-nums" };
  return (
    <Blatt breite={breite} groesse={groesse} polster={ab > 0 ? `${groesse * 0.62}px ${groesse * 1.06}px ${groesse * 0.42}px` : undefined} stil={stil}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: groesse * (ab > 0 ? 0.2 : 0.55) }}>
        <span style={ab > 0 ? { color: F.tinte2, fontSize: groesse * 0.9 } : { fontSize: groesse * (knapp ? 1.6 : 1.55), fontWeight: 800, letterSpacing: "-0.01em" }}>Schlussrechnung</span>
        <span style={{ color: F.tinte2, fontSize: groesse * (ab > 0 ? 0.9 : 1) }}>{ab > 0 ? "letzte Position" : "17.12.2026"}</span>
      </div>
      {POSITIONEN.slice(ab).map(([text, betrag], i) => (
        <div key={text} style={{ ...zeile, borderTop: `${i === 0 ? 2 : 1}px solid ${i === 0 ? F.tinte : F.linie}`, opacity: zeigen(i), transform: `translateY(${(1 - zeigen(i)) * groesse * 0.5}px)` }}>
          <span style={{ whiteSpace: knapp && ab === 0 ? "normal" : "nowrap" }}>{text}</span>
          <span style={{ whiteSpace: "nowrap" }}>{betrag}</span>
        </div>
      ))}
      <div style={{ height: luecke * groesse * 2.35, overflow: "visible", position: "relative" }}>
        <div
          style={{
            position: "absolute",
            inset: `${groesse * 0.18}px ${-groesse * 0.55}px`,
            opacity: luecke,
            borderRadius: groesse * 0.4,
            border: `${Math.max(2, groesse * 0.1)}px dashed ${F.orange}`,
            background: F.orange50,
            boxShadow: `0 0 0 ${puls * groesse * 0.5}px rgba(238,122,18,${0.16 * (1 - puls)})`,
            display: "flex",
            alignItems: "center",
            padding: `0 ${groesse * 0.45}px`,
            fontWeight: 700,
            color: F.orange700,
            whiteSpace: "nowrap",
          }}
        >
          {lueckeText}
        </div>
      </div>
      <div style={{ ...zeile, fontWeight: 800, borderTop: `2px solid ${F.tinte}`, opacity: zeigen(5), marginTop: groesse * 0.1 }}>
        <span>Nettobetrag</span>
        <span>11.670,00 €</span>
      </div>
    </Blatt>
  );
}

/** Kleines Dokumentzeichen auf dem Radar. */
export function Dokument({ breite, haken = 0, stil }: { breite: number; haken?: number; stil?: CSSProperties }) {
  const hoehe = breite * 1.28;
  return (
    <div style={{ position: "relative", width: breite, height: hoehe, ...stil }}>
      <svg width={breite} height={hoehe} viewBox="0 0 100 128" style={{ display: "block", overflow: "visible", filter: "drop-shadow(0 10px 14px rgba(11,37,69,.16))" }}>
        <path d="M10 1h58l31 31v86a9 9 0 0 1-9 9H10a9 9 0 0 1-9-9V10a9 9 0 0 1 9-9Z" fill={F.weiss} stroke={haken > 0.5 ? F.tuerkis500 : F.linieStark} strokeWidth="2.5" />
        <path d="M68 1v22a9 9 0 0 0 9 9h22" fill={F.flaeche} stroke={haken > 0.5 ? F.tuerkis500 : F.linieStark} strokeWidth="2.5" strokeLinejoin="round" />
        <g stroke={F.linieStark} strokeWidth="6" strokeLinecap="round">
          <path d="M20 54h60M20 72h60M20 90h38" />
        </g>
      </svg>
      <Haken groesse={breite * 0.52} auf={haken} stil={{ position: "absolute", right: -breite * 0.2, bottom: -breite * 0.16 }} />
    </div>
  );
}

/** Runder Haken wie in der App. */
export function Haken({ groesse, auf = 1, farbe = F.tuerkis600, stil }: { groesse: number; auf?: number; farbe?: string; stil?: CSSProperties }) {
  return (
    <svg width={groesse} height={groesse} viewBox="0 0 40 40" style={{ display: "block", transform: `scale(${auf})`, opacity: auf > 0.01 ? 1 : 0, ...stil }}>
      <circle cx="20" cy="20" r="19" fill={farbe} stroke={F.weiss} strokeWidth="2" />
      <path d="M12 20.6l5.6 5.6L28.4 15" fill="none" stroke={F.weiss} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
