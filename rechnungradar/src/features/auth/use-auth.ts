"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useMemo, useState } from "react";
import { usePublicConfig } from "@/data/workspace";
import { setDemoMode } from "@/lib/demo-mode";
import { loadPage } from "@/lib/load-page";
import { authMessage } from "./messages";

/** Anmeldedienst im Browser, null solange Supabase nicht eingerichtet ist. */
export function useAuthClient(): SupabaseClient | null {
  const { supabase } = usePublicConfig();
  return useMemo(() => (supabase ? createBrowserClient(supabase.url, supabase.publishableKey) : null), [supabase]);
}

/** Lebt nur bis zum nächsten Laden der Seite und wird ausschließlich im Browser gesetzt. */
let typedEmail = "";

/** Die eingetippte Adresse bleibt beim Wechsel zwischen Anmelden, Registrieren und „Passwort vergessen“ stehen. */
export function useEmail() {
  const [email, setEmail] = useState(typedEmail);
  const change = (value: string) => {
    typedEmail = value;
    setEmail(value);
  };
  return [email, change] as const;
}

/** Führt eine Anfrage aus und merkt sich, ob sie läuft und was schiefging. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ code: string | null; message: string } | null>(null);

  const submit = useCallback(async (action: () => Promise<{ error: unknown }>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      if (!result.error) return true;
      setError({ code: (result.error as { code?: string }).code ?? null, message: authMessage(result.error) });
    } catch (cause) {
      setError({ code: null, message: authMessage(cause) });
    }
    setBusy(false);
    return false;
  }, []);

  return { busy, setBusy, error, setError, submit };
}

/** Nach dem Anmelden weiter in die App. Eine laufende Demo endet damit. */
export function enterApp(path: string): void {
  setDemoMode(false);
  loadPage(path);
}

const NEXT_KEY = "rr_weiter";

/** Merkt sich das Ziel über die Bestätigungs-E-Mail hinweg, zum Beispiel eine Einladung. */
export function rememberNext(path: string): void {
  try {
    window.localStorage.setItem(NEXT_KEY, path);
  } catch {
    // Ohne Speicher landet man nach der Bestätigung auf der Startseite.
  }
}

export function takeRememberedNext(): string | null {
  try {
    const path = window.localStorage.getItem(NEXT_KEY);
    window.localStorage.removeItem(NEXT_KEY);
    return path;
  } catch {
    return null;
  }
}
