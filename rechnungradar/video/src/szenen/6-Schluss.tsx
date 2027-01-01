import { useBuehne } from "../buehne";
import { AB, LANDUNG, WORT } from "../film";
import { ankommen, anteil, fahren, fallen, F, gerade, misch, SCHRIFT } from "../marke";
import { textbreite } from "../schrift";
import { Marke } from "../teile/Logo";
import { kopf } from "../teile/Kopf";
import { Punkt } from "../teile/Punkt";
import { letzterHaken } from "./5-Nutzen";

/** Hier kann später die eigene Adresse stehen, zum Beispiel "rechnungradar.de". Leer heißt: nichts zeigen. */
const KONTAKT = "";

const QUER = { logo: { x: 150, y: 252, groesse: 104 }, spruch: { x: 150, y: 490, groesse: 150, zeilen: ["Was vereinbart war,", "gehört auf die Rechnung"] }, klein: { x: 154, y: 968, groesse: 28 } };
const HOCH = { logo: { x: 92, y: 420, groesse: 84 }, spruch: { x: 92, y: 640, groesse: 128, zeilen: ["Was", "vereinbart war,", "gehört auf", "die Rechnung"] }, klein: { x: 96, y: 1300, groesse: 32 } };

/** Wann das erste Wort jeder Zeile gesprochen wird. */
const WANN = { quer: [WORT.claim, WORT.claim + 1.2], hoch: [WORT.claim, WORT.claim + 0.22, WORT.claim + 1.2, WORT.claim + 1.68] };

/** Der Satz endet, wie der Film begann: Der orange Punkt ist das Satzzeichen. */
export function Schluss() {
  const { t, hoch } = useBuehne();
  if (t < AB.schluss) return null;
  const m = hoch ? HOCH : QUER;
  const wann = hoch ? WANN.hoch : WANN.quer;
  const k = kopf(hoch);
  const gross = anteil(t, AB.schluss + 0.05, AB.schluss + 0.85, fahren);
  const g = misch(k.groesse, m.logo.groesse, gross);
  const logo = { x: misch(k.x, m.logo.x, gross), y: misch(k.y, m.logo.y, gross) - g * 0.16 };
  const logopunkt = { x: logo.x + (g * 1.32 * 28.6) / 40, y: logo.y + (g * 1.32 * 15.4) / 40, r: (g * 1.32 * 3.6) / 40 };

  // vom letzten Haken ins Logo
  const start = letzterHaken(hoch);
  const flug = anteil(t, AB.schluss, AB.schluss + 0.95, fahren);
  const imLogo = AB.schluss + 0.95;

  // aus dem Logo ans Satzende
  const { groesse, zeilen } = m.spruch;
  const letzte = zeilen.length - 1;
  const ziel = { x: m.spruch.x + textbreite(zeilen[letzte]!, groesse, 800, -0.022) + groesse * 0.115, y: m.spruch.y + letzte * groesse * 1.07 + 0.8 * groesse - groesse * 0.075, r: groesse * 0.088 };
  const fall = anteil(t, LANDUNG - 0.62, LANDUNG, fallen);
  const quer = anteil(t, LANDUNG - 0.62, LANDUNG, gerade);
  const huepfer = Math.sin(anteil(t, LANDUNG, LANDUNG + 0.42, gerade) * Math.PI) * groesse * 0.14;
  const puls = Math.sin(anteil(t, imLogo, imLogo + 0.45, gerade) * Math.PI);

  return (
    <div style={{ position: "absolute", inset: 0, fontFamily: SCHRIFT, color: F.tinte }}>
      <div style={{ position: "absolute", left: logo.x, top: logo.y }}>
        <Marke groesse={g} punkt={1 + puls * 0.55} />
      </div>

      {zeilen.map((zeile, i) => {
        const auf = anteil(t, wann[i]! - 0.12, wann[i]! + 0.62);
        return (
          <div key={zeile} style={{ position: "absolute", left: m.spruch.x - 20, top: m.spruch.y + i * groesse * 1.07 - groesse * 0.1, height: groesse * 1.24, padding: "0 20px", overflow: "hidden", opacity: auf > 0 ? 1 : 0 }}>
            <div style={{ paddingTop: groesse * 0.1, fontSize: groesse, fontWeight: 800, letterSpacing: "-0.022em", lineHeight: 1, whiteSpace: "nowrap", transform: `translateY(${(1 - auf) * 112}%)` }}>{zeile}</div>
          </div>
        );
      })}

      <div style={{ position: "absolute", left: m.klein.x, top: m.klein.y, width: hoch ? 860 : 1500, fontSize: m.klein.groesse, fontWeight: 500, lineHeight: 1.35, color: F.tinte3, opacity: anteil(t, LANDUNG + 0.25, LANDUNG + 0.7, gerade) }}>
        {KONTAKT && <div style={{ fontSize: m.klein.groesse * 1.5, fontWeight: 700, color: F.tuerkis700, marginBottom: 12 }}>{KONTAKT}</div>}
        Gezeigt werden Demodaten. Firmen, Personen und Zahlen sind frei erfunden.
      </div>

      {t < imLogo && <Punkt x={misch(start.x, logopunkt.x, flug)} y={misch(start.y, logopunkt.y, flug) - Math.sin(flug * Math.PI) * (hoch ? 60 : 90)} r={misch(start.r, logopunkt.r, flug)} />}
      {t > LANDUNG - 0.62 && <Punkt x={misch(logopunkt.x, ziel.x, quer)} y={misch(logopunkt.y, ziel.y, fall) - huepfer} r={misch(logopunkt.r, ziel.r, quer)} stauchen={t > LANDUNG && t < LANDUNG + 0.16 ? 1 - 0.3 * Math.sin(anteil(t, LANDUNG, LANDUNG + 0.16, gerade) * Math.PI) : 1} wellen={[anteil(t, LANDUNG, LANDUNG + 1.0, ankommen), anteil(t, LANDUNG + 0.35, LANDUNG + 1.4, ankommen)]} />}
    </div>
  );
}
