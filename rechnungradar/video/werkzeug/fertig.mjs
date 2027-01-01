/**
 * Verbindet die stummen Filme mit dem Ton und legt alles in fertig/ ab.
 * Je Format zwei Fassungen: mit Sprecher und ohne Sprecher (Musik, Klänge und Untertitel).
 * Aufruf: node werkzeug/fertig.mjs
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, statSync } from "node:fs";
import path from "node:path";
import { WURZEL } from "./browser.mjs";

const FASSUNGEN = [
  { ton: "mit-stimme", zusatz: "" },
  { ton: "ohne-stimme", zusatz: "-ohne-stimme" },
];
mkdirSync(path.join(WURZEL, "fertig"), { recursive: true });

for (const format of ["quer", "hochkant"]) {
  const bild = path.join(WURZEL, "out", `${format}-stumm.mp4`);
  if (!existsSync(bild)) {
    console.error(`${bild} fehlt. Erst rendern: node werkzeug/film.mjs ${format} --groesse=2`);
    process.exitCode = 1;
    continue;
  }
  for (const { ton, zusatz } of FASSUNGEN) {
    const ziel = path.join(WURZEL, "fertig", `rechnungradar-pitch-${format}${zusatz}.mp4`);
    const angaben = ["-metadata", "title=RechnungRadar AI", "-metadata:s:v:0", "language=deu", "-metadata:s:a:0", "language=deu"];
    execFileSync("ffmpeg", ["-y", "-v", "error", "-i", bild, "-i", path.join(WURZEL, "ton", `${ton}.m4a`), "-map", "0:v:0", "-map", "1:a:0", "-c", "copy", ...angaben, "-movflags", "+faststart", ziel], { stdio: "inherit" });
    console.log(`${path.relative(WURZEL, ziel)}  ${(statSync(ziel).size / 1e6).toFixed(1)} MB`);
  }
}
