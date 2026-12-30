import type { IsoDate, IsoDateTime } from "@/domain/types";

const euroFormat = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const euroWholeFormat = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const decimalFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });

/** 1732.5 → „1.732,50 €“ */
export function formatEuro(value: number): string {
  return euroFormat.format(value);
}

/** Für große Einzelzahlen: ohne Cent. 7842.5 → „7.843 €“ */
export function formatEuroWhole(value: number): string {
  return euroWholeFormat.format(value);
}

export function formatNumber(value: number): string {
  return decimalFormat.format(value);
}

/** Rundet kaufmännisch auf Cent und vermeidet Gleitkommareste wie 0.30000000000000004. */
export function roundCents(value: number): number {
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round((Math.abs(value) + Number.EPSILON) * 100)) / 100;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Byte`;
  if (bytes < 1024 * 1024) return `${formatNumber(Math.round(bytes / 1024))} KB`;
  return `${decimalFormat.format(Math.round((bytes / 1024 / 1024) * 10) / 10)} MB`;
}

/** Kalendertag in der Zeitzone des Geräts, nicht in UTC. */
export function toIsoDate(date: Date): IsoDate {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Liest JJJJ-MM-TT als lokalen Tag. `new Date("2026-12-30")` wäre Mitternacht UTC. */
export function fromIsoDate(value: IsoDate): Date {
  const [year = 1970, month = 1, day = 1] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

const dateFormat = new Intl.DateTimeFormat("de-DE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const longDateFormat = new Intl.DateTimeFormat("de-DE", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const weekdayDateFormat = new Intl.DateTimeFormat("de-DE", {
  weekday: "short",
  day: "numeric",
  month: "short",
});
const timeFormat = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });
const monthFormat = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric" });
const monthShortFormat = new Intl.DateTimeFormat("de-DE", { month: "short" });

export function formatDate(value: IsoDate | IsoDateTime): string {
  return dateFormat.format(value.length === 10 ? fromIsoDate(value) : new Date(value));
}

export function formatLongDate(value: IsoDate | IsoDateTime): string {
  return longDateFormat.format(value.length === 10 ? fromIsoDate(value) : new Date(value));
}

export function formatWeekdayDate(value: IsoDate): string {
  return weekdayDateFormat.format(fromIsoDate(value));
}

export function formatDateTime(value: IsoDateTime): string {
  const date = new Date(value);
  return `${dateFormat.format(date)}, ${timeFormat.format(date)} Uhr`;
}

export function formatMonth(date: Date): string {
  return monthFormat.format(date);
}

export function formatMonthShort(date: Date): string {
  return monthShortFormat.format(date);
}

/** Ganze Kalendertage zwischen zwei Tagen (b − a). Sommerzeitsicher durch UTC-Rechnung. */
export function daysBetween(a: IsoDate, b: IsoDate): number {
  const [ay = 0, am = 1, ad = 1] = a.split("-").map(Number);
  const [by = 0, bm = 1, bd = 1] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

/** „gerade eben“, „vor 5 Minuten“, „gestern“, danach das Datum. */
export function formatRelative(value: IsoDateTime, now: Date = new Date()): string {
  const then = new Date(value);
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);
  if (minutes < 1) return "gerade eben";
  if (minutes < 60) return minutes === 1 ? "vor 1 Minute" : `vor ${minutes} Minuten`;
  const days = daysBetween(toIsoDate(then), toIsoDate(now));
  if (days <= 0) {
    const hours = Math.floor(minutes / 60);
    return hours === 1 ? "vor 1 Stunde" : `vor ${hours} Stunden`;
  }
  if (days === 1) return "gestern";
  if (days < 7) return `vor ${days} Tagen`;
  return formatDate(value);
}

/** Fälligkeit relativ zu heute: „heute“, „morgen“, „3 Tage überfällig“. */
export function formatDue(value: IsoDate, today: IsoDate): string {
  const days = daysBetween(today, value);
  if (days === 0) return "heute";
  if (days === 1) return "morgen";
  if (days === -1) return "1 Tag überfällig";
  if (days < 0) return `${-days} Tage überfällig`;
  if (days < 7) return `in ${days} Tagen`;
  return formatDate(value);
}

/** Zahl mit passender Einzahl oder Mehrzahl: 1 Hinweis, 3 Hinweise. */
export function count(value: number, singular: string, plural: string): string {
  return `${formatNumber(value)} ${value === 1 ? singular : plural}`;
}
