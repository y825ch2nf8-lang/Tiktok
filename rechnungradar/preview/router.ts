import { useSyncExternalStore } from "react";

/**
 * Navigation der Vorschau. Sie läuft als einzelne Seite in einem Rahmen, in dem es keine eigenen Adressen gibt.
 * Darum merkt sie sich die Adresse selbst, statt sie in die Adresszeile zu schreiben.
 */
const KEY = "rr_vorschau_adresse";
const START = "/uebersicht";

interface View {
  path: string;
  /** Steigt bei jedem vollen Seitenwechsel. Danach beginnt die App ohne alte Daten im Speicher. */
  load: number;
}

/** Speicher und Verlauf können in einem fremden Rahmen gesperrt sein. Dann geht es ohne weiter. */
function attempt<T>(action: () => T): T | null {
  try {
    return action();
  } catch {
    return null;
  }
}

let view: View = { path: attempt(() => sessionStorage.getItem(KEY)) ?? START, load: 0 };
const listeners = new Set<() => void>();

function show(next: Partial<View>): void {
  view = { ...view, ...next };
  attempt(() => sessionStorage.setItem(KEY, view.path));
  for (const listener of listeners) listener();
}

export function replace(path: string): void {
  attempt(() => history.replaceState({ path }, ""));
  show({ path });
}

export function push(path: string): void {
  if (path === view.path) return;
  attempt(() => history.pushState({ path }, ""));
  show({ path });
  window.scrollTo(0, 0);
}

export function load(path: string): void {
  attempt(() => history.pushState({ path }, ""));
  show({ path, load: view.load + 1 });
  window.scrollTo(0, 0);
}

attempt(() => history.replaceState({ path: view.path }, ""));
window.addEventListener("popstate", (event) => {
  const path = (event.state as { path?: string } | null)?.path;
  if (path) show({ path });
});

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useView = (): View => useSyncExternalStore(subscribe, () => view);
