/** Ändert nur die Adresse (Reiter, Filter), ohne den Server zu fragen. Next.js hält useSearchParams dabei aktuell. */
export function replaceUrl(path: string): void {
  window.history.replaceState(null, "", path);
}
