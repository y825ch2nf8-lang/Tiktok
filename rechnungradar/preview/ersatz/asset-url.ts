const ASSETS: Record<string, string> = {
  "fonts/sofia-sans-400.ttf": new URL("../../public/fonts/sofia-sans-400.ttf", import.meta.url).href,
  "fonts/sofia-sans-700.ttf": new URL("../../public/fonts/sofia-sans-700.ttf", import.meta.url).href,
};

export function assetUrl(path: string): string {
  const url = ASSETS[path];
  if (!url) throw new Error(`Fehlt in der Vorschau: ${path}`);
  return url;
}
