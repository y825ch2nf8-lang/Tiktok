"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { STEPS, stepNumber, type Step } from "@/domain/flow";
import { cn } from "@/lib/cn";

/**
 * Rahmen für jeden Schritt: Wo bin ich, was tue ich hier, und unten genau ein Knopf für die nächste Aktion.
 * Der Titel bekommt nach einem Wechsel den Fokus, damit auch Vorlesehilfen den neuen Stand ansagen.
 */
export function StepFrame({
  step,
  name,
  title,
  aside,
  description,
  children,
  action,
}: {
  step: Step;
  /** Was in diesem Schritt geschieht, wenn der Titel es nicht selbst sagt. */
  name?: string;
  title: string;
  /** Rechts neben dem Titel, zum Beispiel die Pfeile zum Blättern. */
  aside?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) heading.current?.focus({ preventScroll: true });
    shown.current = true;
  }, [title]);

  return (
    <section aria-label={title}>
      <div className="flex items-end justify-between gap-3">
        <h2 ref={heading} tabIndex={-1} className="min-w-0 outline-none">
          <span className="block text-sm font-semibold text-teal-700">
            Schritt {stepNumber(step)} von {STEPS.length}
            {name && `: ${name}`}
          </span>
          <span className="block text-xl font-bold sm:text-2xl">{title}</span>
        </h2>
        {aside}
      </div>
      {description && <div className="mt-1 max-w-[64ch] text-ink-2">{description}</div>}
      {children && <div className="mt-3.5 space-y-4 sm:mt-5 sm:space-y-5">{children}</div>}
      {action}
    </section>
  );
}

/** Bleibt am unteren Rand stehen, auf dem Handy über der Menüleiste. So ist die nächste Aktion immer in Reichweite. */
export function StickyBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 mt-4 rounded-card border border-line bg-surface p-3 shadow-raised sm:mt-5 sm:px-5 lg:bottom-6",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Der übliche Inhalt der Leiste: links der Stand, rechts der Knopf. Auf dem Handy füllt der Knopf die ganze Breite. */
export function ActionBar({ status, children }: { status?: ReactNode; children: ReactNode }) {
  return (
    <StickyBar>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        {status && <p className="px-1 text-sm text-ink-2 sm:px-0">{status}</p>}
        <div className="grid gap-2 sm:ml-auto sm:flex sm:flex-row-reverse sm:gap-2.5">{children}</div>
      </div>
    </StickyBar>
  );
}
