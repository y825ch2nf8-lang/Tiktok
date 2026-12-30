/**
 * Voller Seitenwechsel statt der üblichen Navigation im Browser. Gedacht für An- und Abmelden:
 * Der Server sieht die neuen Cookies, und aus der alten Sitzung bleibt nichts im Speicher.
 */
export function loadPage(path: string): void {
  window.location.assign(path);
}
