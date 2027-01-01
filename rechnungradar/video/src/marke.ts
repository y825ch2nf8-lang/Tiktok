import { Easing, interpolate } from "remotion";

/** Dieselben Farben wie in der App (src/app/globals.css). */
export const F = {
  tinte: "#0b2545",
  tinte2: "#48627a",
  tinte3: "#5a748b",
  seite: "#f3f9fd",
  weiss: "#ffffff",
  flaeche: "#f7fbfe",
  linie: "#dce9f2",
  linieStark: "#bfd4e3",
  tuerkis50: "#e8f8f7",
  tuerkis100: "#cdeeed",
  tuerkis300: "#7dd6d3",
  tuerkis500: "#0fa3a3",
  tuerkis600: "#0b7c85",
  tuerkis700: "#086670",
  mint50: "#e9faf2",
  mint100: "#d0f4e2",
  mint400: "#45cb9a",
  mint700: "#0a6b4e",
  orange50: "#fff4e8",
  orange100: "#ffe4c9",
  orange: "#ee7a12",
  orange700: "#944400",
} as const;

export const SCHRIFT = '"Sofia Sans", system-ui, sans-serif';

/** Drei Bewegungsarten reichen: ankommen, fahren, fallen. */
export const ankommen = Easing.bezier(0.16, 1, 0.3, 1);
export const fahren = Easing.bezier(0.65, 0, 0.35, 1);
export const fallen = Easing.in(Easing.quad);
export const gerade = Easing.linear;

/** Fortschritt von 0 bis 1 zwischen zwei Zeitpunkten, außerhalb festgehalten. */
export function anteil(t: number, von: number, bis: number, kurve: (x: number) => number = ankommen): number {
  if (bis <= von) return t >= bis ? 1 : 0;
  return interpolate(t, [von, bis], [0, 1], { easing: kurve, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
}

export const misch = (a: number, b: number, x: number) => a + (b - a) * x;

/** Weich ein- und wieder ausblenden. */
export const sichtbar = (t: number, von: number, bis: number, ein = 0.3, aus = 0.3) => Math.min(anteil(t, von, von + ein, gerade), 1 - anteil(t, bis - aus, bis, gerade));

export interface Punkt2 {
  x: number;
  y: number;
}

export const mischPunkt = (a: Punkt2, b: Punkt2, x: number): Punkt2 => ({ x: misch(a.x, b.x, x), y: misch(a.y, b.y, x) });

export const SCHATTEN = {
  karte: "0 34px 70px -34px rgba(11,37,69,.34), 0 6px 18px -6px rgba(11,37,69,.10)",
  papier: "0 26px 50px -28px rgba(11,37,69,.36), 0 3px 10px -3px rgba(11,37,69,.12)",
} as const;
