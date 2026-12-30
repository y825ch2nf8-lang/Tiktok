import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

/** Aufklappbarer Abschnitt für Dinge, die nicht jeder lesen muss. */
export function Disclosure({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <details className={className}>
      <summary className="group inline-flex min-h-11 list-none items-center gap-1.5 text-left font-semibold text-teal-700 [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown className="size-5 shrink-0 transition-transform [details[open]>summary>&]:rotate-180" aria-hidden="true" />
      </summary>
      <div className="max-w-[72ch] pt-1 pb-2 text-ink-2">{children}</div>
    </details>
  );
}
