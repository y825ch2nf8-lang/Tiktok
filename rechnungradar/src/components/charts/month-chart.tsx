"use client";

import { useState } from "react";
import { monthDate, type MonthFigures } from "@/domain/report";
import { cn } from "@/lib/cn";
import { formatEuro, formatEuroWhole, formatMonth, formatMonthShort } from "@/lib/format";

/** Runder Höchstwert für die Achse, dessen Hälfte auch rund ist. */
export function niceMaximum(value: number): number {
  if (value <= 0) return 100;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 4, 6, 8, 10].find((candidate) => candidate * magnitude >= value) ?? 10;
  return step * magnitude;
}

const SERIES = [
  { key: "foundAmount", label: "Gefunden", color: "bg-amber-500" },
  { key: "confirmedAmount", label: "Bestätigt", color: "bg-teal-500" },
] as const;

/**
 * Gefundene und bestätigte Beträge je Monat. Antippen, Zeigen oder Tab wählt einen Monat,
 * seine Werte stehen dann über dem Diagramm. Alle Zahlen stehen zusätzlich in der Tabelle darunter.
 */
export function MonthChart({ rows }: { rows: MonthFigures[] }) {
  const lastWithData = rows.findLastIndex((row) => row.foundAmount + row.confirmedAmount > 0);
  const [chosen, setChosen] = useState<string | null>(null);
  const active = rows.find((row) => row.month === chosen) ?? rows[lastWithData] ?? rows.at(-1);
  const maximum = niceMaximum(Math.max(...rows.map((row) => Math.max(row.foundAmount, row.confirmedAmount))));
  const columns = { gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` };
  if (!active) return null;

  return (
    <figure>
      <figcaption className="mb-4 flex flex-wrap items-baseline gap-x-6 gap-y-1" aria-live="polite">
        <span className="font-semibold max-sm:w-full">{formatMonth(monthDate(active.month))}</span>
        {SERIES.map(({ key, label, color }) => (
          <span key={key} className="flex items-baseline gap-2">
            <span className={cn("size-3 shrink-0 self-center rounded-[3px]", color)} aria-hidden="true" />
            <span className="tabular font-bold">{formatEuro(active[key])}</span>
            <span className="text-sm text-ink-2">{label}</span>
          </span>
        ))}
      </figcaption>
      <div className="flex gap-2.5">
        <div className="tabular flex h-48 shrink-0 flex-col justify-between text-right text-sm text-ink-3" aria-hidden="true">
          {[maximum, maximum / 2, 0].map((tick, index) => (
            <span key={tick} className={cn("leading-none", index === 0 && "-mt-1.5", index === 2 && "-mb-1.5")}>
              {formatEuroWhole(tick)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-48">
            <div className="absolute inset-0 flex flex-col justify-between" aria-hidden="true">
              <span className="border-t border-line" />
              <span className="border-t border-line" />
              <span className="border-t border-line-strong" />
            </div>
            <div className="absolute inset-0 grid" style={columns}>
              {rows.map((row) => (
                <button
                  key={row.month}
                  type="button"
                  onPointerEnter={() => setChosen(row.month)}
                  onFocus={() => setChosen(row.month)}
                  onClick={() => setChosen(row.month)}
                  aria-label={`${formatMonth(monthDate(row.month))}: ${formatEuro(row.foundAmount)} gefunden, ${formatEuro(row.confirmedAmount)} bestätigt`}
                  className={cn("flex h-full items-end justify-center gap-0.5 rounded-t-chip px-[12%] transition-colors", row.month === active.month && "bg-teal-50/80")}
                >
                  {SERIES.map(({ key, color }) => (
                    <span key={key} className={cn("w-full max-w-6 rounded-t-[4px]", color)} style={{ height: `${(row[key] / maximum) * 100}%` }} />
                  ))}
                </button>
              ))}
            </div>
          </div>
          <div className="grid pt-1.5 text-center text-sm text-ink-2" style={columns} aria-hidden="true">
            {rows.map((row) => (
              <span key={row.month} className={cn("truncate", row.month === active.month && "font-semibold text-ink")}>
                {rows.length > 8 ? <span className="sm:hidden">{formatMonthShort(monthDate(row.month)).slice(0, 1)}</span> : null}
                <span className={cn(rows.length > 8 && "max-sm:hidden")}>{formatMonthShort(monthDate(row.month))}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}
