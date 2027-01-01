import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";

export const WURZEL = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Nimmt einen schon vorhandenen Chromium, sonst lädt Remotion selbst einen. */
export function browserPfad() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM;
  const ordner = process.env.PLAYWRIGHT_BROWSERS_PATH ?? "/opt/pw-browsers";
  if (!existsSync(ordner)) return null;
  for (const name of readdirSync(ordner).filter((n) => n.startsWith("chromium_headless_shell-")).sort().reverse())
    for (const unter of readdirSync(path.join(ordner, name))) {
      const datei = path.join(ordner, name, unter, "chrome-headless-shell");
      if (existsSync(datei)) return datei;
    }
  return null;
}

/** Packt das Projekt einmal zusammen. Danach lassen sich beliebig viele Bilder daraus rendern. */
export const packen = () => bundle({ entryPoint: path.join(WURZEL, "src/index.ts"), publicDir: path.join(WURZEL, "public"), onProgress: () => {} });
