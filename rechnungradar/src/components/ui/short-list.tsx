"use client";

import { useState, type ReactNode } from "react";
import { Button } from "./button";

/** Zeigt zuerst nur die ersten Einträge, damit eine Seite überschaubar bleibt. Der Rest kommt auf Wunsch. */
export function ShortList<T>({ items, limit = 4, children }: { items: T[]; limit?: number; children: (item: T) => ReactNode }) {
  const [all, setAll] = useState(false);
  // Für einen einzelnen verborgenen Eintrag lohnt sich kein Knopf.
  const shown = all || items.length <= limit + 1 ? items : items.slice(0, limit);
  return (
    <>
      <ul className="divide-y divide-line">{shown.map(children)}</ul>
      {shown.length < items.length && (
        <Button variant="quiet" className="min-h-13! w-full rounded-none! border-t! border-line!" onClick={() => setAll(true)}>
          Alle {items.length} zeigen
        </Button>
      )}
    </>
  );
}
