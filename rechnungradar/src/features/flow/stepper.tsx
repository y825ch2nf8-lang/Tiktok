import { Check } from "lucide-react";
import { STEPS, stepLabel, stepNumber, type Flow, type Step } from "@/domain/flow";
import { cn } from "@/lib/cn";

/**
 * Die vier Schritte eines Projekts: Haken für erledigt, Türkis für den Schritt, in dem es weitergeht.
 * Ohne onChange ist es eine reine Anzeige, zum Beispiel auf der Startseite.
 */
export function Stepper({ flow, value, onChange, className }: { flow: Flow; value?: Step; onChange?: (step: Step) => void; className?: string }) {
  const viewed = value ?? flow.step;
  return (
    <ol aria-label="Schritte" className={cn("flex", className)}>
      {STEPS.map((step, index) => {
        const previous = STEPS[index - 1];
        const content = (
          <>
            <StepMark step={step} flow={flow} viewed={step === viewed} />
            <span className={cn("mt-1.5 block text-xs leading-tight sm:text-sm", step === viewed ? "font-bold text-ink" : "font-semibold text-ink-2")}>{stepLabel[step]}</span>
            <span className="sr-only">{flow.done[step] ? ", erledigt" : step === flow.step ? ", hier geht es weiter" : ""}</span>
          </>
        );
        const box = "relative flex w-full flex-col items-center rounded-control py-1 text-center";
        return (
          <li key={step} className="relative min-w-0 flex-1" aria-current={step === viewed ? "step" : undefined}>
            {previous && (
              <span aria-hidden="true" className={cn("absolute top-[19px] right-1/2 h-0.5 w-full sm:top-[21px]", flow.done[previous] ? "bg-teal-500" : "bg-line-strong")} />
            )}
            {onChange ? (
              <button type="button" onClick={() => onChange(step)} className={cn(box, "hover:[&>span:nth-child(2)]:text-ink")}>
                {content}
              </button>
            ) : (
              <div className={box}>{content}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function StepMark({ step, flow, viewed }: { step: Step; flow: Flow; viewed: boolean }) {
  const done = flow.done[step];
  return (
    <span
      aria-hidden={done || undefined}
      className={cn(
        // Liegt über der Verbindungslinie, sonst liefe sie durch den Haken.
        "tabular relative z-1 flex size-8 items-center justify-center rounded-full sm:size-9 border-2 font-bold transition-colors",
        done ? "border-teal-600 bg-teal-600 text-white" : step === flow.step ? "border-teal-600 bg-surface text-teal-700" : "border-line-strong bg-surface text-ink-3",
        viewed && "ring-4 ring-teal-100",
      )}
    >
      {done ? <Check className="size-4.5 sm:size-5" strokeWidth={3} aria-hidden="true" /> : stepNumber(step)}
    </span>
  );
}

/** Kurzform für Listen. Der Stand steht immer auch als Text daneben. */
export function StepTrack({ flow, className }: { flow: Flow; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("flex shrink-0 gap-1", className)}>
      {STEPS.map((step) => (
        <span key={step} className={cn("h-1.5 w-5 rounded-full", flow.done[step] ? "bg-teal-500" : step === flow.step ? "bg-teal-300" : "bg-line")} />
      ))}
    </span>
  );
}
