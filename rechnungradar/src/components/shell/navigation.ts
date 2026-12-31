import { ChartColumn, ClipboardCheck, FolderOpen, House, KanbanSquare, ListChecks, Settings, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Erklärt im Menü „Mehr“, was einen dort erwartet. */
  hint?: string;
}

export const NAV = {
  start: { href: "/uebersicht", label: "Start", icon: House },
  projects: { href: "/projekte", label: "Projekte", icon: FolderOpen },
  findings: { href: "/rechnungspruefung", label: "Hinweise", icon: ClipboardCheck },
  tasks: { href: "/aufgaben", label: "Aufgaben", icon: ListChecks },
  reports: { href: "/berichte", label: "Berichte", icon: ChartColumn, hint: "Gefundene und bestätigte Beträge, Monat für Monat" },
  plus: { href: "/projects-plus", label: "Projects Plus", icon: KanbanSquare, hint: "Zusatzmodul: Aufgabentafel, Team und Termine" },
  settings: { href: "/einstellungen", label: "Einstellungen", icon: Settings, hint: "Unternehmen, Team, Verbindungen und Daten" },
} satisfies Record<string, NavItem>;

export const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);
