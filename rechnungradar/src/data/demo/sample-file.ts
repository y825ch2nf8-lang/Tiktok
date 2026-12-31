import { assetUrl } from "@/lib/asset-url";

/** Lädt die Originaldatei eines Beispiels aus public/beispiele. Die Vorschau erzeugt sie stattdessen auf dem Gerät. */
export async function loadSampleFile(path: string): Promise<ArrayBuffer | null> {
  const response = await fetch(assetUrl(path)).catch(() => null);
  return response?.ok ? response.arrayBuffer() : null;
}
