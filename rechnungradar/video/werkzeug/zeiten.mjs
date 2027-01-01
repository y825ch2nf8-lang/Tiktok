/**
 * Schreibt den Zeitplan aus src/film.ts nach ton/zeiten.json, damit Ton und Untertitel dieselben Zeiten lesen wie das Bild.
 * Schreibt außerdem fertig/untertitel.srt. Dort stehen alle Sätze, auch die, die im Bild schon groß zu lesen sind.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { WURZEL } from "./browser.mjs";
const film = await import("../src/film.ts");

const { AB, SPRECHER, WORT, SCHRITTE_AB, ABLAUF, BEISPIEL, TIPP, LANDUNG, UNTERTITEL, DAUER } = film;
await writeFile(path.join(WURZEL, "ton", "zeiten.json"), `${JSON.stringify({ AB, SPRECHER, WORT, SCHRITTE_AB, ABLAUF, BEISPIEL, TIPP, LANDUNG, DAUER }, null, 1)}\n`);

const zeit = (s) => {
  const ms = Math.round(s * 1000);
  const z = (n, l = 2) => String(n).padStart(l, "0");
  return `${z(Math.floor(ms / 3600000))}:${z(Math.floor(ms / 60000) % 60)}:${z(Math.floor(ms / 1000) % 60)},${z(ms % 1000, 3)}`;
};
await mkdir(path.join(WURZEL, "fertig"), { recursive: true });
const srt = UNTERTITEL.map((u, i) => `${i + 1}\n${zeit(u.von)} --> ${zeit(u.bis)}\n${u.text}\n`).join("\n");
await writeFile(path.join(WURZEL, "fertig", "untertitel.srt"), srt);
console.log(`ton/zeiten.json und fertig/untertitel.srt geschrieben, ${UNTERTITEL.length} Untertitel, ${DAUER.toFixed(2)} s`);
