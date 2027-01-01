/**
 * Rendert den stummen Film. Der Ton kommt danach dazu (werkzeug/ton.py und werkzeug/fertig.mjs).
 * Aufruf: node werkzeug/film.mjs quer|hochkant [--groesse=1] [--jedes=1] [--von=0 --bis=77] [--kerne=4] [--ziel=out/x.mp4]
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { browserPfad, packen, WURZEL } from "./browser.mjs";

const [id = "quer"] = process.argv.slice(2);
const option = (name, sonst) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? sonst;
const ziel = path.resolve(WURZEL, option("ziel", `out/${id}-stumm.mp4`));
await mkdir(path.dirname(ziel), { recursive: true });

const serveUrl = await packen();
const browserExecutable = browserPfad();
const composition = await selectComposition({ serveUrl, id, browserExecutable });
const { fps, durationInFrames } = composition;
const von = Math.round(Number(option("von", 0)) * fps);
const bis = Math.min(durationInFrames, Math.round(Number(option("bis", 1e6)) * fps)) - 1;
const start = Date.now();
let gemeldet = -1;
await renderMedia({
  composition,
  serveUrl,
  browserExecutable,
  codec: "h264",
  outputLocation: ziel,
  muted: true,
  imageFormat: "jpeg",
  jpegQuality: 96,
  crf: Number(option("crf", 17)),
  x264Preset: option("preset", "medium"),
  pixelFormat: "yuv420p",
  colorSpace: "bt709",
  scale: Number(option("groesse", 1)),
  everyNthFrame: Number(option("jedes", 1)),
  frameRange: [von, bis],
  concurrency: Number(option("kerne", 4)),
  offthreadVideoCacheSizeInBytes: 1.5e9,
  logLevel: "error",
  onProgress: ({ progress, renderedFrames }) => {
    const p = Math.floor(progress * 10);
    if (p > gemeldet) {
      gemeldet = p;
      console.log(`${id}: ${p * 10} %, ${renderedFrames} Bilder, ${Math.round((Date.now() - start) / 1000)} s`);
    }
  },
});
console.log(`fertig: ${ziel}, ${Math.round((Date.now() - start) / 1000)} s`);
process.exit(0);
