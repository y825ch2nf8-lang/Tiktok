import { useBuehne } from "../buehne";
import { AB, WORT } from "../film";
import { ankommen, anteil, fahren, F, gerade, misch, SCHRIFT, type Punkt2 } from "../marke";
import { Haken } from "../teile/Belege";
import { Karte } from "../teile/Karten";
import { Punkt } from "../teile/Punkt";
import { hakenNachBestaetigung } from "./4-Entscheiden";

const QUER = { x: 88, zeilen: [338, 494, 650], schrift: 76, haken: 40, karte: { x: 1184, y: 118, breite: 636, hoehe: 752 } };
const HOCH = { x: 64, zeilen: [332, 438, 544], schrift: 66, haken: 34, karte: { x: 144, y: 656, breite: 740, hoehe: 608 } };

const ZEILEN = [
  { text: "Weniger Kontrolle von Hand", ab: WORT.vonHand - 0.25 },
  { text: "Alle Projekte im Blick", ab: WORT.projekte - 0.2 },
  { text: "Weniger vergessen", ab: WORT.vergessen - 0.35 },
];

/** Echte Karten der App. Von der Projektliste und dem Ergebnis ist nur der obere Teil zu sehen. */
const KARTEN = [
  { datei: "karte-vergleich", original: { b: 358, h: 275 } },
  { datei: "karte-projekte", original: { b: 358, h: 876 } },
  { datei: "karte-ergebnis", original: { b: 358, h: 390 } },
];

const Z = { ende: AB.schluss };

/** Der letzte Haken. Von hier fliegt der Punkt am Schluss ins Logo. */
export const letzterHaken = (hoch: boolean): Punkt2 & { r: number } => {
  const m = hoch ? HOCH : QUER;
  return { x: m.x + m.haken, y: m.zeilen[2]!, r: m.haken };
};

export function Nutzen() {
  const { t, hoch } = useBuehne();
  if (t < AB.nutzen || t > Z.ende + 0.3) return null;
  const m = hoch ? HOCH : QUER;
  const abgang = anteil(t, Z.ende - 0.25, Z.ende + 0.2, gerade);
  const start = hakenNachBestaetigung(hoch);
  const flug = anteil(t, AB.nutzen, AB.nutzen + 0.55, fahren);
  const { karte } = m;

  return (
    <div style={{ position: "absolute", inset: 0, fontFamily: SCHRIFT, color: F.tinte }}>
      {ZEILEN.map((z, i) => {
        const da = anteil(t, z.ab, z.ab + 0.5);
        const y = m.zeilen[i]!;
        const ort = i === 0 ? { x: misch(start.x, m.x + m.haken, flug), y: misch(start.y, y, flug), r: misch(start.r, m.haken, flug) } : { x: m.x + m.haken, y, r: m.haken };
        const auf = i === 0 ? 1 : da;
        const weg = i === 2 ? 1 - anteil(t, Z.ende - 0.05, Z.ende, gerade) : 1 - abgang;
        return (
          <div key={z.text}>
            <Haken groesse={ort.r * 2} auf={auf} farbe={F.mint700} stil={{ position: "absolute", left: ort.x - ort.r, top: ort.y - ort.r, opacity: weg * Math.min(1, auf * 3) }} />
            <div style={{ position: "absolute", left: m.x + m.haken * 2 + (hoch ? 26 : 34), top: y, transform: `translateY(-50%) translateX(${(1 - da) * 40}px)`, opacity: da * (1 - abgang), fontSize: m.schrift, fontWeight: 800, letterSpacing: "-0.024em", lineHeight: 1, whiteSpace: "nowrap" }}>{z.text}</div>
          </div>
        );
      })}

      {/* Das Orange wächst über den letzten Haken, dann fliegt der Punkt ins Logo. */}
      {t > Z.ende - 0.32 && t < Z.ende && <Punkt x={m.x + m.haken} y={m.zeilen[2]!} r={m.haken * anteil(t, Z.ende - 0.32, Z.ende - 0.04, ankommen)} />}

      {/* Der Stapel wird als Ganzes ausgeblendet, sonst scheinen die Karten durcheinander durch. */}
      <div style={{ position: "absolute", inset: 0, opacity: 1 - abgang }}>
        {KARTEN.map((k, i) => {
          const ab = ZEILEN[i]!.ab;
          const herein = anteil(t, ab, ab + 0.75, ankommen);
          if (herein <= 0) return null;
          // Kommt die nächste Karte, rückt diese einen Schritt nach hinten.
          const zurueck = KARTEN.slice(i + 1).reduce((s, _, j) => s + anteil(t, ZEILEN[i + 1 + j]!.ab, ZEILEN[i + 1 + j]!.ab + 0.75, fahren), 0);
          const massstab = karte.breite / k.original.b;
          const sichtbareHoehe = Math.min(k.original.h, karte.hoehe / massstab);
          const versatz = ((karte.hoehe - sichtbareHoehe * massstab) / 2) * (1 - Math.min(1, zurueck));
          return (
            <div key={k.datei} style={{ position: "absolute", left: karte.x, top: karte.y + versatz, opacity: anteil(herein, 0, 0.3, gerade), transform: `translate(${(1 - herein) * 520}px, ${-zurueck * (hoch ? 24 : 30)}px) scale(${1 - zurueck * 0.055})`, transformOrigin: "50% 0" }}>
              <Karte datei={k.datei} breite={karte.breite} original={k.original} hoehe={sichtbareHoehe} radius={34} weich={sichtbareHoehe < k.original.h * 0.7} />
              <div style={{ position: "absolute", inset: 0, borderRadius: 34, background: F.seite, opacity: 0.45 * Math.min(1, zurueck) }} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
