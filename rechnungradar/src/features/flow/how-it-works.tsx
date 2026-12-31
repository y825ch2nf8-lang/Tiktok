import { cn } from "@/lib/cn";

const PARTS = [
  { title: "Projekt anlegen", text: "Projektname und Kunde genügen." },
  { title: "Dokumente hinzufügen", text: "Angebot, Auftrag, Änderungen, Stunden und Rechnung. Einfach alle auf einmal." },
  { title: "KI-Prüfung starten", text: "Die Dokumente werden gelesen und miteinander verglichen." },
  { title: "Hinweise entscheiden", text: "Sie sehen, was auf der Rechnung fehlen könnte, und bestätigen oder verwerfen es." },
];

/** Die vier Schritte in einfachen Worten, für alle, die zum ersten Mal hier sind. */
export function HowItWorks({ className }: { className?: string }) {
  return (
    <ol className={cn("space-y-0", className)}>
      {PARTS.map(({ title, text }, index) => (
        <li key={title} className="relative flex gap-4 pb-5 last:pb-0">
          {index < PARTS.length - 1 && <span className="absolute top-9 bottom-0 left-[17px] w-0.5 bg-teal-100" aria-hidden="true" />}
          <span className="tabular relative flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-teal-600 bg-surface font-bold text-teal-700" aria-hidden="true">
            {index + 1}
          </span>
          <span className="min-w-0 pt-1">
            <span className="block font-bold">{title}</span>
            <span className="block text-ink-2">{text}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
