/** Verbindet Klassennamen und lässt leere weg. */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
