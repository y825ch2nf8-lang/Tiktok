import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-card border border-line bg-surface shadow-card", className)} {...props} />;
}

export function SectionHeader({
  title,
  description,
  action,
  className,
  id,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-x-4 gap-y-1", className)}>
      <div className="min-w-0">
        <h2 id={id} className="text-lg font-bold">
          {title}
        </h2>
        {description && <p className="text-sm text-ink-2">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  actionsOnPhone = true,
  above,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  /** false, wenn der Platz oben auf dem Handy für etwas Wichtigeres gebraucht wird. */
  actionsOnPhone?: boolean;
  above?: ReactNode;
}) {
  return (
    <header className="mb-5 sm:mb-7">
      {above}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
          {description && <div className="mt-1 max-w-[68ch] text-ink-2">{description}</div>}
        </div>
        {actions && <div className={cn("flex flex-wrap gap-2.5", !actionsOnPhone && "max-sm:hidden")}>{actions}</div>}
      </div>
    </header>
  );
}
