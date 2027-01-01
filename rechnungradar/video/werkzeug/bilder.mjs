/**
 * Rendert einzelne Zeitpunkte als Kontaktbogen, um Szenen schnell zu prüfen.
 * Aufruf: node werkzeug/bilder.mjs quer 0,1.5,3 [--breite=640] [--ziel=out/bogen.png] [--einzeln]
 */
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { browserPfad, packen, WURZEL } from "./browser.mjs";

const [id = "quer", zeiten = "0"] = process.argv.slice(2);
const option = (name, sonst) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? sonst;
const breite = Number(option("breite", id === "quer" ? 640 : 300));
const ziel = path.resolve(WURZEL, option("ziel", `out/bogen-${id}.png`));
const ordner = path.join(WURZEL, "out", option("ordner", `einzeln-${id}`));

await rm(ordner, { recursive: true, force: true });
await mkdir(ordner, { recursive: true });
const serveUrl = await packen();
const browser = await openBrowser("chrome", { browserExecutable: browserPfad() });
const composition = await selectComposition({ serveUrl, id, puppeteerInstance: browser });
const liste = zeiten.split(",").map(Number);
let naechste = 0;
await Promise.all(
  Array.from({ length: 3 }, async () => {
    while (naechste < liste.length) {
      const i = naechste++;
      await renderStill({
        serveUrl,
        composition,
        puppeteerInstance: browser,
        frame: Math.min(composition.durationInFrames - 1, Math.round(liste[i] * composition.fps)),
        output: path.join(ordner, `${String(i).padStart(3, "0")}.png`),
        onBrowserLog: (l) => l.type === "error" && console.log(l.text.slice(0, 300)),
      });
    }
  }),
);
await browser.close({ silent: true });
const spalten = Math.max(1, Math.floor(1960 / (breite + 8)));
execFileSync("ffmpeg", ["-y", "-v", "error", "-i", path.join(ordner, "%03d.png"), "-vf", `scale=${breite}:-1:flags=area,tile=${spalten}x${Math.ceil(liste.length / spalten)}:padding=8:color=gray`, "-frames:v", "1", ziel]);
console.log(ziel);
process.exit(0);
