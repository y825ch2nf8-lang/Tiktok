import { F, SCHRIFT } from "../marke";

/** Das Zeichen aus der App (src/components/logo.tsx). Bögen, Zeiger und Punkt lassen sich einzeln aufziehen. */
export function Zeichen({ groesse, bogen = 1, zeiger = 1, punkt = 1, kachel = 1 }: { groesse: number; bogen?: number; zeiger?: number; punkt?: number; kachel?: number }) {
  const strich = (anteil: number) => ({ pathLength: 1, strokeDasharray: "1 1", strokeDashoffset: 1 - anteil, opacity: anteil > 0.001 ? 1 : 0 });
  return (
    <svg width={groesse} height={groesse} viewBox="0 0 40 40" style={{ display: "block", overflow: "visible" }}>
      <rect width="40" height="40" rx="11" fill={F.tinte} style={{ transform: `scale(${kachel})`, transformOrigin: "20px 20px" }} />
      <g fill="none" strokeWidth="2.6" strokeLinecap="round">
        <path d="M7 28a13 13 0 0 1 26 0" stroke={F.tuerkis300} {...strich(bogen)} />
        <path d="M13.5 28a6.5 6.5 0 0 1 13 0" stroke={F.tuerkis500} {...strich(bogen)} />
        <path d="M20 28 27.6 17" stroke={F.weiss} {...strich(zeiger)} />
      </g>
      <circle cx="28.6" cy="15.4" r={3.6 * punkt} fill={F.orange} />
    </svg>
  );
}

/** Zeichen und Name nebeneinander. Die Schriftgröße bestimmt alles andere. */
export function Marke({ groesse, untereinander = false, bogen, zeiger, punkt }: { groesse: number; untereinander?: boolean; bogen?: number; zeiger?: number; punkt?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: untereinander ? "column" : "row", alignItems: untereinander ? "flex-start" : "center", gap: groesse * (untereinander ? 0.34 : 0.36), fontFamily: SCHRIFT, fontWeight: 800, fontSize: groesse, letterSpacing: "-0.015em", color: F.tinte, whiteSpace: "nowrap", lineHeight: 1 }}>
      <Zeichen groesse={groesse * 1.32} bogen={bogen} zeiger={zeiger} punkt={punkt} />
      <span>RechnungRadar AI</span>
    </div>
  );
}
