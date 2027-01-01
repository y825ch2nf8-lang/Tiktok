import { continueRender, delayRender } from "remotion";
import latein from "../../src/styles/fonts/sofia-sans-latin.woff2";
import lateinErweitert from "../../src/styles/fonts/sofia-sans-latin-ext.woff2";

/** Dieselbe Schrift wie in der App. Gerendert wird erst, wenn sie geladen ist. */
const warten = delayRender("Schrift laden");
const schnitte = [
  new FontFace("Sofia Sans", `url(${latein}) format("woff2")`, { weight: "1 1000", unicodeRange: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }),
  new FontFace("Sofia Sans", `url(${lateinErweitert}) format("woff2")`, { weight: "1 1000", unicodeRange: "U+0100-02BA, U+1E00-1E9F, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF" }),
];
Promise.all(schnitte.map((s) => s.load()))
  .then((fertig) => {
    for (const s of fertig) document.fonts.add(s);
    continueRender(warten);
  })
  .catch((fehler) => {
    throw fehler;
  });

let leinwand: CanvasRenderingContext2D | null = null;

/** Breite eines Textes in Pixeln, mit derselben Laufweite wie im Bild (in em). */
export function textbreite(text: string, groesse: number, gewicht = 800, laufweite = -0.02): number {
  leinwand ??= document.createElement("canvas").getContext("2d");
  if (!leinwand) return 0;
  leinwand.font = `${gewicht} ${groesse}px "Sofia Sans"`;
  leinwand.letterSpacing = `${laufweite * groesse}px`;
  return leinwand.measureText(text).width;
}
