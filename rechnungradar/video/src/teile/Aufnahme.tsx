import type { CSSProperties, ReactNode } from "react";
import { Freeze, OffthreadVideo, staticFile, useVideoConfig } from "remotion";
import breit1 from "../../public/aufnahmen/breit/1-projekt.json";
import breit2 from "../../public/aufnahmen/breit/2-dokumente.json";
import breit3 from "../../public/aufnahmen/breit/3-pruefung.json";
import breit4 from "../../public/aufnahmen/breit/4-hinweis.json";
import handy1 from "../../public/aufnahmen/handy/1-projekt.json";
import handy2 from "../../public/aufnahmen/handy/2-dokumente.json";
import handy3 from "../../public/aufnahmen/handy/3-pruefung.json";
import handy4 from "../../public/aufnahmen/handy/4-hinweis.json";
import { anteil, fahren, F, gerade, misch, SCHATTEN, type Punkt2 } from "../marke";

export type Geraet = "breit" | "handy";
export type Teil = "1-projekt" | "2-dokumente" | "3-pruefung" | "4-hinweis";

export interface Kasten {
  x: number;
  y: number;
  b: number;
  h: number;
}

interface Protokoll {
  fps: number;
  bilder: number;
  marken: Record<string, { bild: number; kaesten: Record<string, Kasten> }>;
  tipps: Array<{ name: string; bild: number; x: number; y: number }>;
}

/** Was der Rekorder zu jeder Aufnahme mitgeschrieben hat: Zeitpunkte, Positionen, Tipps. */
const PROTOKOLLE: Record<Geraet, Record<Teil, Protokoll>> = {
  breit: { "1-projekt": breit1, "2-dokumente": breit2, "3-pruefung": breit3, "4-hinweis": breit4 } as unknown as Record<Teil, Protokoll>,
  handy: { "1-projekt": handy1, "2-dokumente": handy2, "3-pruefung": handy3, "4-hinweis": handy4 } as unknown as Record<Teil, Protokoll>,
};

export const GROESSE: Record<Geraet, { b: number; h: number }> = { breit: { b: 1120, h: 700 }, handy: { b: 390, h: 800 } };

export const markeBild = (geraet: Geraet, teil: Teil, marke: string): number => {
  const m = PROTOKOLLE[geraet][teil].marken[marke];
  if (!m) throw new Error(`Marke ${marke} fehlt in ${geraet}/${teil}`);
  return m.bild;
};

export const kasten = (geraet: Geraet, teil: Teil, marke: string, name: string): Kasten => {
  const k = PROTOKOLLE[geraet][teil].marken[marke]?.kaesten[name];
  if (!k) throw new Error(`Kasten ${marke}/${name} fehlt in ${geraet}/${teil}`);
  return k;
};

export const tipp = (geraet: Geraet, teil: Teil, name: string) => {
  const t = PROTOKOLLE[geraet][teil].tipps.find((x) => x.name === name);
  if (!t) throw new Error(`Tipp ${name} fehlt in ${geraet}/${teil}`);
  return t;
};

export const mitte = (k: Kasten): Punkt2 => ({ x: k.x + k.b / 2, y: k.y + k.h / 2 });

/** Welches Bild der Aufnahme zu welcher Filmzeit steht. Dazwischen läuft sie gleichmäßig. */
export type Fahrplan = Array<[film: number, bild: number]>;

export function bildBei(plan: Fahrplan, t: number): number {
  const erster = plan[0]!;
  if (t <= erster[0]) return erster[1];
  for (let i = 1; i < plan.length; i++) {
    const [t0, n0] = plan[i - 1]!;
    const [t1, n1] = plan[i]!;
    if (t <= t1) return misch(n0, n1, t1 > t0 ? (t - t0) / (t1 - t0) : 1);
  }
  return plan[plan.length - 1]![1];
}

/** Blick auf die Aufnahme: welcher Punkt in der Mitte steht (Pixel der App) und wie viele Filmpixel ein App-Pixel groß ist. */
export interface Kamera extends Punkt2 {
  zoom: number;
}

/** Kamerafahrt aus Stationen: [Ankunft, Dauer der Fahrt, Ziel]. */
export type Fahrt = Array<[an: number, dauer: number, ziel: Kamera]>;

export function kameraBei(fahrt: Fahrt, t: number): Kamera {
  let k = fahrt[0]![2];
  for (const [an, dauer, ziel] of fahrt.slice(1)) {
    const x = anteil(t, an - dauer, an, fahren);
    if (x <= 0) break;
    k = { x: misch(k.x, ziel.x, x), y: misch(k.y, ziel.y, x), zoom: Math.exp(misch(Math.log(k.zoom), Math.log(ziel.zoom), x)) };
  }
  return k;
}

/** Fenster im Film, in dem die Aufnahme zu sehen ist. */
export type FensterMass = Kasten;

/** Hält den Ausschnitt innerhalb der Aufnahme, damit nie ein leerer Rand erscheint. */
function halten(geraet: Geraet, f: FensterMass, k: Kamera): Kamera {
  const g = GROESSE[geraet];
  const zoom = Math.max(k.zoom, f.b / g.b, f.h / g.h);
  const hb = f.b / zoom / 2;
  const hh = f.h / zoom / 2;
  return { zoom, x: Math.min(g.b - hb, Math.max(hb, k.x)), y: Math.min(g.h - hh, Math.max(hh, k.y)) };
}

/** Wo ein Punkt der App im Film liegt. */
export function filmOrt(geraet: Geraet, f: FensterMass, kamera: Kamera, p: Punkt2): Punkt2 {
  const k = halten(geraet, f, kamera);
  return { x: f.x + f.b / 2 + (p.x - k.x) * k.zoom, y: f.y + f.h / 2 + (p.y - k.y) * k.zoom };
}

/** Ein Bild der Aufnahme, formatfüllend im Elternelement, dessen Breite es bestimmt. */
export function Aufnahmebild({ geraet, teil, bild, stil }: { geraet: Geraet; teil: Teil; bild: number; stil?: CSSProperties }) {
  const { fps } = useVideoConfig();
  const p = PROTOKOLLE[geraet][teil];
  const n = Math.min(p.bilder - 1, Math.max(0, Math.floor(bild + 1e-6)));
  return (
    <Freeze frame={((n + 0.5) / p.fps) * fps}>
      <OffthreadVideo muted src={staticFile(`aufnahmen/${geraet}/${teil}.mp4`)} style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", ...stil }} />
    </Freeze>
  );
}

export interface Lage {
  teil: Teil;
  plan: Fahrplan;
  /** Ab wann diese Aufnahme die vorige ablöst. */
  ab: number;
  /** Dauer der Überblendung. 0 ist ein harter Wechsel, wie ihn die App bei einer neuen Seite macht. */
  blende?: number;
}

/** Das Fenster mit der echten App. Mehrere Aufnahmen liegen hintereinander und werden kurz überblendet. */
export function Fenster({ geraet, mass, kamera, lagen, t, radius = 26, stil, children }: { geraet: Geraet; mass: FensterMass; kamera: Kamera; lagen: Lage[]; t: number; radius?: number; stil?: CSSProperties; children?: ReactNode }) {
  const k = halten(geraet, mass, kamera);
  const g = GROESSE[geraet];
  // Kurz halten: Beide Seiten tragen Text, der sich sonst lesbar überlagert.
  const blende = (l: Lage) => l.blende ?? 0.1;
  // Nur zeichnen, was man sieht: die oberste fertige Lage und die, die gerade darüber einblendet.
  let unten = 0;
  lagen.forEach((l, i) => {
    if (t >= l.ab + blende(l)) unten = i;
  });
  return (
    <div style={{ position: "absolute", left: mass.x, top: mass.y, width: mass.b, height: mass.h, borderRadius: radius, overflow: "hidden", background: F.seite, boxShadow: `${SCHATTEN.karte}, 0 0 0 1.5px ${F.linie}`, ...stil }}>
      <div style={{ position: "absolute", left: mass.b / 2 - k.x * k.zoom, top: mass.h / 2 - k.y * k.zoom, width: g.b * k.zoom, height: g.h * k.zoom }}>
        {lagen.map((l, i) => i >= unten && t >= l.ab && <Aufnahmebild key={l.teil} geraet={geraet} teil={l.teil} bild={bildBei(l.plan, t)} stil={{ opacity: i === unten ? 1 : anteil(t, l.ab, l.ab + blende(l), gerade) }} />)}
      </div>
      {children}
    </div>
  );
}
