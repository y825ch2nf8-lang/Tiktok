import { useBuehne } from "../buehne";
import { UNTERTITEL } from "../film";
import { F, SCHRIFT } from "../marke";

/** Immer am selben, freigehaltenen Platz: quer unten, hochkant über der Bedienleiste von TikTok. */
export function Untertitel() {
  const { t, hoch, b } = useBuehne();
  const zeile = UNTERTITEL.find((u) => t >= u.von - 0.04 && t < u.bis);
  if (!zeile || zeile.imBild) return null;
  return (
    <div style={{ position: "absolute", left: hoch ? 64 : 0, width: hoch ? 900 : b, top: hoch ? 1304 : 938, height: hoch ? 150 : 104, display: "flex", alignItems: hoch ? "flex-start" : "center", justifyContent: "center", textAlign: "center", fontFamily: SCHRIFT, fontSize: hoch ? 56 : 48, fontWeight: 700, lineHeight: 1.22, letterSpacing: "-0.008em", color: F.tinte, textWrap: "balance" }}>
      <span style={{ maxWidth: hoch ? 900 : 1500 }}>{zeile.text}</span>
    </div>
  );
}
