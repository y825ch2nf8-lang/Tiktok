/**
 * Erzeugt die Beispieldokumente der Demo:
 *   npm run beispiele
 * Schreibt echte Dateien nach public/beispiele und den ausgelesenen Text nach src/demo/beispiele.json.
 * Der Text kommt aus demselben Leser, den auch hochgeladene Dateien durchlaufen.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { renderToBuffer } from "@react-pdf/renderer";
import { extractDocument } from "../../src/extraction";
import { MIME_TYPES } from "../../src/extraction/file-check";
import { buildSample } from "./bauen";
import { SAMPLES } from "./inhalte";

const target = new URL("../../public/beispiele/", import.meta.url);
rmSync(target, { recursive: true, force: true });

const entries = [];
for (const project of SAMPLES) {
  mkdirSync(new URL(`${project.key}/`, target), { recursive: true });
  for (const content of project.documents) {
    const data = await buildSample(project, content, async (element) => new Uint8Array(await renderToBuffer(element)));
    writeFileSync(new URL(`${project.key}/${content.file}`, target), data);
    const result = await extractDocument({ name: content.file, data });
    if (result.status !== "done") throw new Error(`${content.file}: ${result.note}`);
    entries.push({
      project: project.key,
      kind: content.kind,
      fileName: content.file,
      mimeType: MIME_TYPES[content.format],
      sizeBytes: data.length,
      text: result.text,
    });
  }
}
writeFileSync(new URL("../../src/demo/beispiele.json", import.meta.url), `${JSON.stringify(entries, null, 1)}\n`);
console.log(`${entries.length} Beispieldokumente erzeugt`);
