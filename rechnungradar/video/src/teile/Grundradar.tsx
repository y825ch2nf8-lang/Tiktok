import { useBuehne } from "../buehne";
import { anteil, fahren, F, gerade, misch } from "../marke";

export const halbkreis = (x: number, y: number, r: number) => `M${x - r} ${y}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;

/** Platz des Radars am unteren Rand (nur hochkant). Dort liegt bei TikTok und Reels die Beschreibung, deshalb steht hier nie Text. */
export const GRUND = { x: 540, y: 1952, r: 430 };

/** Das Radar läuft unter der App weiter, bis es am Schluss ins Logo zieht. */
export function Grundradar({ von, bis }: { von: number; bis: number }) {
  const { t, hoch } = useBuehne();
  if (!hoch || t < von || t > bis + 0.7) return null;
  const { x, y, r } = GRUND;
  const runde = ((t - von) % 5.3334) / 5.3334;
  const strahl = anteil(runde, 0.1, 0.62, fahren);
  const da = Math.min(anteil(runde, 0.1, 0.18, gerade), 1 - anteil(runde, 0.54, 0.64, gerade));
  const weg = anteil(t, bis, bis + 0.7, fahren);
  return (
    <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible", transform: `translateY(${misch(0, 460, weg)}px)` }}>
      <path d={halbkreis(x, y, r)} fill={F.flaeche} />
      <path d={halbkreis(x, y, r * 0.42)} fill={F.tuerkis50} />
      <g fill="none" stroke={F.linieStark}>
        <path d={halbkreis(x, y, r * 0.42)} strokeWidth={2.1} />
        <path d={halbkreis(x, y, r * 0.71)} strokeWidth={2.1} />
        <path d={halbkreis(x, y, r)} strokeWidth={4.2} />
      </g>
      <g opacity={da * 0.8} style={{ transform: `rotate(${strahl * 180}deg)`, transformOrigin: `${x}px ${y}px` }}>
        {[34, 22, 11].map((g) => {
          const w = (g * Math.PI) / 180;
          return <path key={g} d={`M${x} ${y}L${x - r} ${y}A${r} ${r} 0 0 0 ${x - r * Math.cos(w)} ${y + r * Math.sin(w)}Z`} fill={F.tuerkis500} opacity={0.13} />;
        })}
        <line x1={x} y1={y} x2={x - r} y2={y} stroke={F.tuerkis500} strokeWidth={4} />
      </g>
    </svg>
  );
}
