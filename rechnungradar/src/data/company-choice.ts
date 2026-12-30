import type { Id } from "@/domain/types";
import type { Mode } from "@/lib/config";

const key = (mode: Mode) => `rr_company_${mode}`;

/** Merkt sich pro Browser, welches Unternehmen zuletzt offen war. null vergisst die Auswahl. */
export function rememberCompany(mode: Mode, companyId: Id | null): void {
  try {
    if (companyId) window.localStorage.setItem(key(mode), companyId);
    else window.localStorage.removeItem(key(mode));
  } catch {
    // Ohne Speicher gilt die Auswahl nur bis zum Neuladen.
  }
}

export function rememberedCompany(mode: Mode): Id | null {
  try {
    return window.localStorage.getItem(key(mode));
  } catch {
    return null;
  }
}
