import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type Tone = "neutral" | "teal" | "mint" | "amber" | "red";

const tones: Record<Tone, string> = {
  neutral: "bg-page text-ink-2",
  teal: "bg-teal-50 text-teal-700",
  mint: "bg-mint-50 text-mint-700",
  amber: "bg-amber-50 text-amber-700",
  red: "bg-red-50 text-red-700",
};

export function Badge({
  tone = "neutral",
  icon,
  children,
  className,
}: {
  tone?: Tone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-chip px-2 py-0.5 text-sm font-semibold whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
