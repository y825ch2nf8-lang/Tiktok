import { ChartColumn, ClipboardCheck, FolderOpen, KanbanSquare, ListChecks, Radar, Settings, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  /** Kurzform für die schmale Leiste am unteren Rand. */
  short?: string;
  icon: LucideIcon;
}

export const NAV = {
  overview: { href: "/uebersicht", label: "Übersicht", icon: Radar },
  projects: { href: "/projekte", label: "Projekte", icon: FolderOpen },
  check: { href: "/rechnungspruefung", label: "Rechnungsprüfung", short: "Prüfung", icon: ClipboardCheck },
  tasks: { href: "/aufgaben", label: "Aufgaben", icon: ListChecks },
  reports: { href: "/berichte", label: "Berichte", icon: ChartColumn },
  plus: { href: "/projects-plus", label: "Projects Plus", icon: KanbanSquare },
  settings: { href: "/einstellungen", label: "Einstellungen", icon: Settings },
} satisfies Record<string, NavItem>;

export const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);
