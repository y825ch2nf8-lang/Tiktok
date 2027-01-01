import type { CSSProperties } from "react";
import { Img, staticFile } from "remotion";
import { F, SCHATTEN } from "../marke";
import { Aufnahmebild, GROESSE, type Geraet, type Kasten, type Teil } from "./Aufnahme";

/** Einzelne Karte der App, in vierfacher Auflösung aufgenommen. hoehe schneidet unten ab, breite ist die Breite im Film. */
export function Karte({ datei, breite, original, hoehe, polster = 0, radius = 20, weich = false, stil }: { datei: string; breite: number; original: { b: number; h: number }; hoehe?: number; polster?: number; radius?: number; weich?: boolean; stil?: CSSProperties }) {
  const massstab = breite / original.b;
  const h = (hoehe ?? original.h) * massstab;
  const maske = weich ? "linear-gradient(#000 82%, transparent 100%)" : undefined;
  return (
    <div style={{ boxSizing: "border-box", width: breite + polster * 2, padding: polster, background: F.weiss, borderRadius: radius, boxShadow: `${SCHATTEN.karte}, 0 0 0 1.5px ${F.linie}`, overflow: "hidden", ...stil }}>
      <div style={{ width: breite, height: h, overflow: "hidden", maskImage: maske, WebkitMaskImage: maske }}>
        <Img src={staticFile(`aufnahmen/handy/${datei}.png`)} style={{ display: "block", width: breite, height: original.h * massstab }} />
      </div>
    </div>
  );
}

/** Ein Stück direkt aus dem Bild einer Aufnahme, vergrößert. */
export function Ausschnitt({ geraet, teil, bild, bereich, massstab, radius, stil }: { geraet: Geraet; teil: Teil; bild: number; bereich: Kasten; massstab: number; radius: number; stil?: CSSProperties }) {
  const g = GROESSE[geraet];
  return (
    <div style={{ position: "absolute", width: bereich.b * massstab, height: bereich.h * massstab, borderRadius: radius * massstab, overflow: "hidden", background: F.weiss, boxShadow: SCHATTEN.karte, ...stil }}>
      <div style={{ position: "absolute", left: -bereich.x * massstab, top: -bereich.y * massstab, width: g.b * massstab, height: g.h * massstab }}>
        <Aufnahmebild geraet={geraet} teil={teil} bild={bild} />
      </div>
    </div>
  );
}
