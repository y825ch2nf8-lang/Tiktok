import { saveFile as saveInBrowser } from "../../src/lib/save-file";
import { showMessage } from "../meldung";

interface Downloads {
  save(request: { filename: string; data: Blob }): Promise<unknown>;
}
interface ClaudeFrame {
  use(name: "downloads"): Promise<Downloads | null>;
}

const claude = (window as { claude?: ClaudeFrame }).claude;
// Gleich zu Beginn anfragen, damit beim Antippen niemand warten muss.
const downloads = claude?.use("downloads").catch(() => null);

const HINTS: Record<string, string> = {
  rate_limited: "Es ist noch eine Nachfrage zum Speichern offen. Bitte einen Moment warten und noch einmal tippen.",
  host_unavailable: "Diese App kann keine Dateien speichern. Öffnen Sie die Vorschau im Browser, dort geht es.",
  too_large: "Die Datei ist zum Speichern in der Vorschau zu groß.",
};

/** In Claude speichert der Rahmen die Datei und fragt vorher nach. Außerhalb geht es wie in der App. */
export async function saveFile(data: Blob, fileName: string): Promise<boolean> {
  if (!downloads) return saveInBrowser(data, fileName);
  const waited = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 8_000));
  const target = await Promise.race([downloads, waited]);
  if (!target) {
    showMessage("Speichern ist in dieser Ansicht der Vorschau nicht möglich. In der App selbst geht es.");
    return false;
  }
  try {
    // Der Rahmen kennt keine .eml-Dateien. Eine E-Mail ist lesbarer Text, also bekommt sie diese Endung.
    await target.save({ filename: fileName.replace(/\.eml$/i, ".txt"), data });
    return true;
  } catch (cause) {
    const code = (cause as { code?: string } | null)?.code ?? "";
    if (code !== "declined") showMessage(HINTS[code] ?? "Die Datei konnte in der Vorschau nicht gespeichert werden.");
    return false;
  }
}
