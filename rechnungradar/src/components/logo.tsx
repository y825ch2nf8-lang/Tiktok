import { cn } from "@/lib/cn";

/** Bildmarke: halber Radarkreis mit einem Fund. Dasselbe Motiv wie auf der Übersicht. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-9", className)} aria-hidden="true">
      <rect width="40" height="40" rx="11" fill="#0b2545" />
      <path d="M7 28a13 13 0 0 1 26 0" fill="none" stroke="#7dd6d3" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M13.5 28a6.5 6.5 0 0 1 13 0" fill="none" stroke="#0fa3a3" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M20 28 27.6 17" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="28.6" cy="15.4" r="3.6" fill="#ee7a12" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="text-lg leading-none font-extrabold tracking-[-0.01em]">RechnungRadar AI</span>
    </span>
  );
}
