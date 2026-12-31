"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { replaceUrl } from "@/lib/replace-url";

/**
 * Filter, die in der Adresse stehen, damit sie das Neuladen überstehen.
 * Zwei schnelle Änderungen bauen aufeinander auf, auch wenn die Seite dazwischen noch nicht neu gezeichnet ist.
 */
export function useUrlFilter(path: string) {
  const params = useSearchParams();
  const latest = useRef(params.toString());
  useEffect(() => {
    latest.current = params.toString();
  }, [params]);

  /** Leere Werte verschwinden aus der Adresse. */
  const change = (values: Record<string, string>) => {
    const query = new URLSearchParams(latest.current);
    for (const [key, value] of Object.entries(values)) {
      if (value) query.set(key, value);
      else query.delete(key);
    }
    latest.current = query.toString();
    replaceUrl(latest.current ? `${path}?${latest.current}` : path);
  };
  return [params, change] as const;
}
