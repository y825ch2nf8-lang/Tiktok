import { ankommen, anteil, fahren, F, gerade, misch, type Punkt2 } from "../marke";

/** Weg des Zeigers: [Ankunft, Dauer, Ziel]. */
export type Weg = Array<[an: number, dauer: number, ziel: Punkt2]>;

export function wegBei(weg: Weg, t: number): Punkt2 {
  let p = weg[0]![2];
  for (const [an, dauer, ziel] of weg.slice(1)) {
    const x = anteil(t, an - dauer, an, fahren);
    if (x <= 0) break;
    // leicht gebogen, wie eine Hand die Maus führt
    const bogen = Math.sin(x * Math.PI) * 0.06;
    const dx = ziel.x - p.x;
    const dy = ziel.y - p.y;
    p = { x: misch(p.x, ziel.x, x) - dy * bogen, y: misch(p.y, ziel.y, x) + dx * bogen };
  }
  return p;
}

/** Welle beim Tippen. */
export function Tippwelle({ ort, t, wann, groesse }: { ort: Punkt2; t: number; wann: number; groesse: number }) {
  const w = anteil(t, wann, wann + 0.55, ankommen);
  if (w <= 0 || w >= 1) return null;
  return <div style={{ position: "absolute", left: ort.x - groesse / 2, top: ort.y - groesse / 2, width: groesse, height: groesse, borderRadius: "50%", border: `${groesse * 0.05}px solid ${F.tuerkis500}`, background: "rgba(15,163,163,.14)", transform: `scale(${0.25 + 0.75 * w})`, opacity: 1 - w }} />;
}

const gedrueckt = (t: number, tipps: number[]) => tipps.reduce((s, w) => Math.max(s, t < w ? anteil(t, w - 0.1, w, gerade) : 1 - anteil(t, w, w + 0.16, gerade)), 0);

/** Mauszeiger für die Aufnahme am Computer. */
export function Maus({ ort, t, tipps, auf = 1, groesse = 46 }: { ort: Punkt2; t: number; tipps: number[]; auf?: number; groesse?: number }) {
  return (
    <svg width={groesse} height={groesse * 1.4} viewBox="0 0 20 28" style={{ position: "absolute", left: ort.x - groesse * 0.1, top: ort.y - groesse * 0.1, overflow: "visible", opacity: auf, transform: `scale(${1 - 0.14 * gedrueckt(t, tipps)})`, transformOrigin: "10% 7%", filter: "drop-shadow(0 4px 5px rgba(11,37,69,.35))" }}>
      <path d="M2 2v20.2l5-4.6 3.3 7.6 3.7-1.6-3.2-7.4h6.8Z" fill={F.tinte} stroke={F.weiss} strokeWidth="1.7" strokeLinejoin="round" />
    </svg>
  );
}

/** Fingerkuppe für die Aufnahme am Handy: nur kurz vor und nach dem Tippen zu sehen. */
export function Finger({ ort, t, tipps, groesse = 92 }: { ort: Punkt2; t: number; tipps: number[]; groesse?: number }) {
  const da = tipps.reduce((s, w) => Math.max(s, Math.min(anteil(t, w - 0.5, w - 0.2, gerade), 1 - anteil(t, w + 0.16, w + 0.4, gerade))), 0);
  if (da <= 0) return null;
  const druck = gedrueckt(t, tipps);
  return <div style={{ position: "absolute", left: ort.x - groesse / 2, top: ort.y - groesse / 2, width: groesse, height: groesse, borderRadius: "50%", background: "rgba(11,37,69,.26)", border: "4px solid rgba(255,255,255,.92)", boxSizing: "border-box", boxShadow: "0 10px 24px -8px rgba(11,37,69,.5)", opacity: da, transform: `scale(${misch(1.25, 1, da) * (1 - 0.2 * druck)})` }} />;
}

