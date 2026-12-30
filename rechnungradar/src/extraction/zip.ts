import { strFromU8, unzipSync } from "fflate";

/** Obergrenze für entpackte Inhalte. Schützt vor Dateien, die sich auf Gigabytes aufblähen. */
const MAX_UNPACKED_BYTES = 60 * 1024 * 1024;

export class UnpackedTooLargeError extends Error {
  constructor() {
    super("Die Datei ist entpackt zu groß und wurde nicht gelesen.");
  }
}

/** Namen aller Einträge, ohne etwas zu entpacken. null bei beschädigter Datei. */
export function listZipEntries(data: Uint8Array): string[] | null {
  const names: string[] = [];
  try {
    unzipSync(data, {
      filter: (file) => {
        names.push(file.name);
        return false;
      },
    });
  } catch {
    return null;
  }
  return names;
}

/** Entpackt nur die gewünschten Einträge als Text. */
export function readZipTexts(data: Uint8Array, wanted: (name: string) => boolean): Map<string, string> {
  let total = 0;
  let tooLarge = false;
  const files = unzipSync(data, {
    filter: (file) => {
      if (!wanted(file.name)) return false;
      total += file.originalSize;
      if (total > MAX_UNPACKED_BYTES) {
        tooLarge = true;
        return false;
      }
      return true;
    },
  });
  if (tooLarge) throw new UnpackedTooLargeError();
  return new Map(Object.entries(files).map(([name, bytes]) => [name, strFromU8(bytes)]));
}
