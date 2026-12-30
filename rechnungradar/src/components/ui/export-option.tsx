import type { ReactNode } from "react";

/** Zeile in Export-Fenstern: Symbol, was man bekommt, Knopf. */
export function ExportOption({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3.5 py-3.5 first:pt-0">
      <span className="text-teal-700">{icon}</span>
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold">{title}</h3>
        <p className="text-sm text-ink-2">{text}</p>
      </div>
      {children}
    </li>
  );
}
