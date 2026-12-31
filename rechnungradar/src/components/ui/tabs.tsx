"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface TabItem<Key extends string> {
  key: Key;
  label: string;
  /** Kleine Zahl neben der Beschriftung, z. B. offene Hinweise. */
  badge?: number;
}

/**
 * Reiter mit Pfeiltasten-Bedienung. Der Inhalt wird für den aktiven Reiter gezeichnet.
 * Auf dem Handy brechen sie um, damit keiner abgeschnitten ist.
 */
export function Tabs<Key extends string>({
  label,
  items,
  value,
  onChange,
  children,
}: {
  label: string;
  items: Array<TabItem<Key>>;
  value: Key;
  onChange: (key: Key) => void;
  children: ReactNode;
}) {
  const id = useId();
  const refs = useRef(new Map<Key, HTMLButtonElement>());

  const onKeyDown = (event: KeyboardEvent) => {
    const index = items.findIndex((item) => item.key === value);
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    const target =
      event.key === "Home" ? items[0] : event.key === "End" ? items.at(-1) : step ? items[(index + step + items.length) % items.length] : undefined;
    if (!target) return;
    event.preventDefault();
    onChange(target.key);
    refs.current.get(target.key)?.focus();
  };

  return (
    <>
      <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="mb-5 flex flex-wrap gap-1.5 sm:gap-1 sm:border-b sm:border-line">
        {items.map((item) => {
          const active = item.key === value;
          return (
            <button
              key={item.key}
              ref={(node) => {
                if (node) refs.current.set(item.key, node);
                else refs.current.delete(item.key);
              }}
              type="button"
              role="tab"
              id={`${id}-tab-${item.key}`}
              aria-selected={active}
              aria-controls={`${id}-panel`}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(item.key)}
              className={cn(
                "flex min-h-11 items-center gap-1.5 px-3.5 font-semibold whitespace-nowrap transition-colors",
                "max-sm:rounded-full max-sm:border max-sm:text-sm sm:-mb-px sm:border-b-3",
                active ? "max-sm:border-ink max-sm:bg-ink max-sm:text-white sm:border-teal-600 sm:text-ink" : "text-ink-2 hover:text-ink max-sm:border-line-strong max-sm:bg-surface sm:border-transparent",
              )}
            >
              {item.label}
              {item.badge ? (
                <span className="tabular min-w-6 rounded-full bg-amber-100 px-1.5 text-center text-sm font-bold text-amber-700">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${value}`}>
        {children}
      </div>
    </>
  );
}

/** Umschalter für zwei bis vier Ansichten derselben Liste. */
export function Segmented<Key extends string>({
  label,
  items,
  value,
  onChange,
  className,
}: {
  label: string;
  items: Array<TabItem<Key>>;
  value: Key;
  onChange: (key: Key) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      // Umbrechen statt wischen: Abgeschnittene Filter findet auf dem Handy niemand.
      className={cn("flex flex-wrap gap-1.5", className)}
    >
      {items.map((item) => {
        const active = item.key === value;
        return (
          <button
            key={item.key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(item.key)}
            className={cn(
              "flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap transition-colors",
              active ? "border-ink bg-ink text-white" : "border-line-strong bg-surface text-ink-2 hover:border-teal-500 hover:text-ink",
            )}
          >
            {item.label}
            {item.badge !== undefined && <span className={cn("tabular", active ? "text-white/80" : "text-ink-3")}>{item.badge}</span>}
          </button>
        );
      })}
    </div>
  );
}
