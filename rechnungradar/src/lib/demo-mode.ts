import { MODE_COOKIE } from "./config";

const DAYS = 30;

/** Schaltet den Demo-Modus für diesen Browser ein oder aus. Der Server liest nur diese Markierung. */
export function setDemoMode(on: boolean): void {
  const secure = window.location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${MODE_COOKIE}=${on ? "demo" : ""}; path=/; max-age=${on ? DAYS * 86_400 : 0}; samesite=lax${secure}`;
}
