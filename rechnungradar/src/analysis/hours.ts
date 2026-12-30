import { parseGermanNumber } from "@/lib/numbers";
import { roundCents } from "@/lib/format";

export interface TimesheetRow {
  activity: string;
  hours: number;
  /** Ausdrücklich als Regie oder Zusatz gekennzeichnet. */
  extra: boolean;
  /** Ausdrücklich im Festpreis enthalten. */
  included: boolean;
  raw: string;
}

export interface Timesheet {
  rows: TimesheetRow[];
  /** Summe aller Zeilen, null wenn keine Stunden gefunden wurden. */
  total: number | null;
  /** Stunden, die zusätzlich abrechenbar sein können. */
  billable: number | null;
  /** true, wenn der Beleg selbst sagt, was Regie ist und was nicht. */
  classified: boolean;
  /** Summe, die im Beleg steht (kann falsch sein). */
  statedTotal: number | null;
}

const EXTRA = /\b(?:regie\w*|zusatz\w*|zusätzlich\w*|mehraufwand|nachtrag|außervertraglich)\b/i;
const INCLUDED = /\b(?:festpreis|pauschal\w*|im angebot|laut angebot|inklusive|enthalten|vertragsleistung)\b/i;
const SUM_ROW = /^\s*(?:gesamt|summe|total|stunden gesamt|gesamtstunden)\b/i;
const HOURS_HEADER = /^(?:stunden|std\.?|h|dauer|arbeitszeit|stunden \(h\)|dauer \(h\)|std\. gesamt)$/i;
const ACTIVITY_HEADER = /^(?:tätigkeit(?:en)?|leistung|beschreibung|arbeit(?:en)?|bezeichnung|aufgabe)$/i;

/** „4,5“, „4,5 Std.“ und „4:30“ (Excel speichert Stunden oft als Uhrzeit). */
function readHours(cell: string): number | null {
  const clock = /^(\d{1,3}):([0-5]\d)$/.exec(cell);
  if (clock) return roundCents(Number(clock[1]) + Number(clock[2]) / 60);
  return parseGermanNumber(cell.replace(/\s?(?:Std\.?|Stunden?|h)$/i, ""));
}

export function parseTimesheet(text: string): Timesheet {
  const rows: TimesheetRow[] = [];
  let hoursColumn = -1;
  let activityColumn = -1;
  let statedTotal: number | null = null;

  const lines = text.split(/\r?\n/);
  // Gilt der ganze Beleg als Regie? Das steht in der Überschrift, nicht in den Zeilen.
  const heading = lines.slice(0, 8).filter((line) => !line.includes("\t")).join(" ");
  const wholeSheetExtra = EXTRA.test(heading);

  for (const raw of lines) {
    if (!raw.trim()) continue;
    // PDF-Tabellen kommen mit mehreren Leerzeichen statt Tabulatoren.
    const cells = raw.trim().split(raw.includes("\t") ? "\t" : / {2,}/).map((cell) => cell.trim());

    const header = cells.findIndex((cell) => HOURS_HEADER.test(cell));
    if (cells.length >= 2 && header >= 0) {
      hoursColumn = header;
      activityColumn = cells.findIndex((cell) => ACTIVITY_HEADER.test(cell));
      continue;
    }

    let hours: number | null = null;
    let activity = "";
    if (hoursColumn >= 0 && cells.length >= 2) {
      // Fehlt in einer PDF-Zeile eine Spalte, stehen die Stunden trotzdem ganz rechts.
      const shifted = !raw.includes("\t") && hoursColumn >= cells.length;
      hours = readHours(cells[shifted ? cells.length - 1 : hoursColumn] ?? "");
      activity = cells[activityColumn] ?? cells.filter((cell) => /[a-zäöüß]{3}/i.test(cell)).join(", ");
    } else {
      const match = /(\d{1,3}(?:,\d+)?)\s?(?:Std\b\.?|Stunden\b|h\b)\s*$/i.exec(raw.trim());
      if (match) {
        hours = parseGermanNumber(match[1] ?? "");
        activity = raw
          .slice(0, raw.lastIndexOf(match[0].trim()))
          .replace(/^\s*\d{1,2}\.\d{1,2}\.(?:\d{2,4})?\s*/, "")
          .replace(/\t/g, " ")
          .trim();
      }
    }
    if (hours === null || hours < 0) continue;
    if (SUM_ROW.test(raw)) {
      statedTotal = hours;
      continue;
    }
    if (hours > 24) continue; // Mehr als ein Tag je Zeile ist keine Tagesbuchung.
    rows.push({
      activity,
      hours,
      extra: EXTRA.test(raw),
      included: INCLUDED.test(raw),
      raw: raw.trim(),
    });
  }

  if (rows.length === 0) {
    return { rows, total: statedTotal, billable: statedTotal, classified: wholeSheetExtra, statedTotal };
  }

  const sum = (list: TimesheetRow[]) => roundCents(list.reduce((total, row) => total + row.hours, 0));
  const anyExtra = rows.some((row) => row.extra);
  const anyIncluded = rows.some((row) => row.included);
  // Einzelne „Zusatz“-Zeilen zählen nur dann allein, wenn nicht schon der ganze Beleg Regie ist.
  const billableRows = anyExtra && !wholeSheetExtra ? rows.filter((row) => row.extra) : rows.filter((row) => !row.included);

  return {
    rows,
    total: sum(rows),
    billable: sum(billableRows),
    classified: wholeSheetExtra || anyExtra || anyIncluded,
    statedTotal,
  };
}
