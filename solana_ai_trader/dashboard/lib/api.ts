"use client";
// REST + WebSocket zum Backend. Lesen ist offen, Steuern (Not-Aus, Schließen, Freigaben) braucht den API-Token.

import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveEvent, State } from "./types";

const TOKEN_KEY = "solana_trader_api_token";

/** Backend-Adresse: NEXT_PUBLIC_API_URL oder derselbe Rechner auf Port 8000. */
export function apiBase(): string {
  const env = process.env.NEXT_PUBLIC_API_URL;
  if (env) return env.replace(/\/$/, "");
  if (typeof window === "undefined") return "http://127.0.0.1:8000";
  return `${window.location.protocol}//${window.location.hostname}:8000`;
}

export function wsUrl(): string {
  return apiBase().replace(/^http/, "ws") + "/ws";
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function errorText(res: Response): Promise<string> {
  try {
    const body = await res.json();
    if (typeof body?.detail === "string") return body.detail;
  } catch {
    /* kein JSON */
  }
  return `HTTP ${res.status}`;
}

export async function getJSON<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(apiBase() + path, { signal, cache: "no-store" });
  if (!res.ok) throw new ApiError(await errorText(res), res.status);
  return (await res.json()) as T;
}

export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* privater Modus: Token gilt nur für diese Sitzung */
  }
}

export async function postJSON<T>(path: string, body: unknown, token: string): Promise<T> {
  const res = await fetch(apiBase() + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body ?? {}),
  });
  if (res.status === 401) {
    setToken(null);
    throw new ApiError("API-Token ist falsch – bitte neu eingeben.", 401);
  }
  if (!res.ok) throw new ApiError(await errorText(res), res.status);
  return (await res.json()) as T;
}

const RELOAD_DEBOUNCE_MS = 400;
const POLL_MS = 15000;
const MAX_EVENTS = 60;

export interface Live {
  state: State | null;
  events: LiveEvent[];
  connected: boolean;
  error: string | null;
  /** Zählt jedes Neuladen hoch: Reiter laden ihre eigenen Daten neu, wenn sich tick ändert. */
  tick: number;
  reload: () => void;
}

/** Verbindet /ws, hält die letzten Events und lädt /api/state neu, sobald etwas passiert. */
export function useLive(): Live {
  const [state, setState] = useState<State | null>(null);
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      setState(await getJSON<State>("/api/state"));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? `Backend nicht erreichbar (${apiBase()}): ${e.message}` : "Backend nicht erreichbar");
    }
    setTick((t) => t + 1);
  }, []);

  const reload = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void load(), RELOAD_DEBOUNCE_MS);
  }, [load]);

  useEffect(() => {
    void load();
    let ws: WebSocket | null = null;
    let closed = false;
    let retry = 1000;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      ws = new WebSocket(wsUrl());
      ws.onopen = () => {
        setConnected(true);
        retry = 1000;
      };
      ws.onmessage = (msg) => {
        try {
          const ev = JSON.parse(String(msg.data)) as LiveEvent;
          if (ev.type !== "hello") setEvents((prev) => [ev, ...prev].slice(0, MAX_EVENTS));
          if (!ev.replay) reload();
        } catch {
          /* kaputte Nachricht ignorieren */
        }
      };
      ws.onclose = () => {
        setConnected(false);
        if (!closed) {
          retryTimer = setTimeout(connect, retry);
          retry = Math.min(retry * 2, 30000);
        }
      };
      ws.onerror = () => ws?.close();
    };
    connect();
    // Sicherheitsnetz, falls der WebSocket hängt: regelmäßig neu laden.
    const poll = setInterval(() => void load(), POLL_MS);
    return () => {
      closed = true;
      clearInterval(poll);
      if (retryTimer) clearTimeout(retryTimer);
      if (timer.current) clearTimeout(timer.current);
      ws?.close();
    };
  }, [load, reload]);

  return { state, events, connected, error, tick, reload };
}

export interface Fetched<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
}

/** Lädt einen Endpunkt und bei jeder tick-Änderung neu. Alte Daten bleiben sichtbar, bis neue da sind. */
export function useApi<T>(path: string | null, tick: number): Fetched<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!path) return;
    const ctrl = new AbortController();
    setLoading(true);
    getJSON<T>(path, ctrl.signal)
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [path, tick]);

  return { data, error, loading };
}

/** Steuerbefehl, den die Seite mit Token-Abfrage ausführt (siehe app/page.tsx). */
export type Control = <T = unknown>(path: string, body?: unknown, confirmText?: string) => Promise<T | null>;
