import type { CSSProperties } from "react";
import { F } from "../marke";

/** Der orange Punkt: die Arbeit, die niemand vergessen darf. Er läuft durch den ganzen Film. */
export function Punkt({ x, y, r, farbe = F.orange, stauchen = 1, wellen = [], stil }: { x: number; y: number; r: number; farbe?: string; stauchen?: number; wellen?: number[]; stil?: CSSProperties }) {
  return (
    <svg style={{ position: "absolute", left: 0, top: 0, width: 1, height: 1, overflow: "visible", ...stil }}>
      {wellen.map((w, i) => w > 0 && w < 1 && <circle key={i} cx={x} cy={y} r={r * (1 + w * 3.4)} fill="none" stroke={farbe} strokeWidth={r * 0.22 * (1 - w)} opacity={0.75 * (1 - w)} />)}
      <ellipse cx={x} cy={y} rx={r / Math.sqrt(stauchen)} ry={r * Math.sqrt(stauchen)} fill={farbe} />
    </svg>
  );
}
