import Link from "next/link";
import { LinkButton } from "@/components/ui/button";
import { flowOf, nextActionOf } from "@/domain/flow";
import type { ProjectSummary } from "@/domain/stats";
import { projectPath } from "@/lib/routes";
import { Stepper } from "../flow/stepper";

/** Das Wichtigste auf der Startseite: genau ein Projekt, genau eine Aktion. */
export function NextStepCard({ summary }: { summary: ProjectSummary }) {
  const { project } = summary;
  const flow = flowOf(summary);
  const action = nextActionOf(summary);
  return (
    <section aria-labelledby="als-naechstes" className="flex flex-col rounded-card border-2 border-teal-500 bg-surface p-5 shadow-card sm:p-7" data-testid="naechster-schritt">
      <h2 id="als-naechstes" className="text-xl font-bold sm:text-2xl">
        Als Nächstes: {action.title}
      </h2>
      <p className="mt-1">
        <Link href={projectPath(project.id)} className="font-semibold text-teal-700 underline-offset-3 hover:underline">
          {project.name}
        </Link>
        <span className="text-ink-2 max-sm:hidden">, {project.customerName}</span>
      </p>
      <Stepper flow={flow} className="mt-4 mb-3 sm:mt-5 sm:mb-4" />
      <p className="mb-4 text-ink-2 sm:mb-5">{action.text}</p>
      <LinkButton size="lg" href={projectPath(project.id, { step: flow.step })} className="mt-auto w-full">
        {action.button}
      </LinkButton>
    </section>
  );
}
