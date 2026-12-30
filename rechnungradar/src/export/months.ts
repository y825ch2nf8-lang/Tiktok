import { monthDate, type MonthFigures } from "@/domain/report";
import { formatMonth } from "@/lib/format";
import { toCsv } from "./csv";

/** Monatsübersicht als Tabelle. Anzahlen als Text, damit aus 3 Projekten nicht 3,00 wird. */
export const monthsCsv = (months: MonthFigures[]): string =>
  toCsv(
    ["Monat", "Geprüfte Projekte", "Gefundene Hinweise", "Gefunden netto (EUR)", "Bestätigte Zusatzleistungen", "Bestätigt netto (EUR)"],
    months.map((entry) => [formatMonth(monthDate(entry.month)), String(entry.reviewed), String(entry.found), entry.foundAmount, String(entry.confirmed), entry.confirmedAmount]),
  );
