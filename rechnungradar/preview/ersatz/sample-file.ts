/** Erzeugt die Beispieldatei auf dem Gerät, aus derselben Quelle wie public/beispiele. */
export async function loadSampleFile(path: string): Promise<ArrayBuffer | null> {
  const [, key, file] = path.split("/");
  const { createSample } = await import("../beispiel");
  return createSample(key, file);
}
