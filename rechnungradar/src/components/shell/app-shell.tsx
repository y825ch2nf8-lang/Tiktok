"use client";

import { Check, ChevronsUpDown, Ellipsis, LogOut, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Logo, LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useFindings } from "@/data/queries";
import { useWorkspace } from "@/data/workspace";
import { memberRoleLabel } from "@/domain/labels";
import { cn } from "@/lib/cn";
import { NewCompanyDialog } from "./new-company-dialog";
import { isActive, NAV, type NavItem } from "./navigation";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase();
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-teal-100 text-sm font-bold text-teal-700", className)}
    >
      {initials(name)}
    </span>
  );
}

function CountBadge({ value }: { value: number }) {
  if (value === 0) return null;
  return (
    <span className="tabular ml-auto min-w-6 shrink-0 rounded-full bg-amber-100 px-1.5 text-center text-sm font-bold text-amber-700">
      {value}
      <span className="sr-only"> offene Hinweise</span>
    </span>
  );
}

function SidebarLink({ item, badge = 0 }: { item: NavItem; badge?: number }) {
  const active = isActive(usePathname(), item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-11 items-center gap-3 rounded-control px-3 font-semibold transition-colors",
        active ? "bg-teal-50 text-teal-700" : "text-ink-2 hover:bg-page hover:text-ink",
      )}
    >
      <Icon className="size-5.5 shrink-0" strokeWidth={active ? 2.3 : 1.9} aria-hidden="true" />
      {item.label}
      <CountBadge value={badge} />
    </Link>
  );
}

function CompanyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { memberships, company, switchCompany, mode } = useWorkspace();
  const router = useRouter();
  const [creating, setCreating] = useState(false);

  const choose = (id: string) => {
    onOpenChange(false);
    if (id === company.id) return;
    switchCompany(id);
    // Ein geöffnetes Projekt gehört zum vorherigen Unternehmen.
    router.push("/uebersicht");
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange} title="Unternehmen wechseln" description="Jedes Unternehmen hat eigene Projekte, Dokumente und Mitglieder.">
        <ul className="space-y-2">
          {memberships.map(({ company: entry, role }) => (
            <li key={entry.id}>
              <button
                type="button"
                onClick={() => choose(entry.id)}
                aria-current={entry.id === company.id ? "true" : undefined}
                className={cn(
                  "flex min-h-14 w-full items-center gap-3 rounded-inner border px-3.5 text-left transition-colors",
                  entry.id === company.id ? "border-teal-500 bg-teal-50" : "border-line hover:border-teal-500",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{entry.name}</span>
                  <span className="block text-sm text-ink-2">Ihre Rolle: {memberRoleLabel[role]}</span>
                </span>
                {entry.id === company.id && <Check className="size-5 text-teal-700" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
        <Button
          variant="quiet"
          className="mt-3"
          icon={<Plus className="size-5" aria-hidden="true" />}
          onClick={() => {
            onOpenChange(false);
            setCreating(true);
          }}
        >
          Weiteres Unternehmen anlegen
        </Button>
        {mode === "demo" && <p className="mt-2 text-sm text-ink-2">In der Demo sind zwei erfundene Unternehmen angelegt.</p>}
      </Dialog>
      <NewCompanyDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}

function CompanyButton({ onClick, className }: { onClick: () => void; className?: string }) {
  const { company } = useWorkspace();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Unternehmen: ${company.name}. Wechseln`}
      className={cn("flex min-h-11 min-w-0 items-center gap-2 rounded-control px-3 text-left font-semibold transition-colors hover:bg-page", className)}
    >
      <span className="truncate">{company.name}</span>
      <ChevronsUpDown className="size-4.5 shrink-0 text-ink-3" aria-hidden="true" />
    </button>
  );
}

function MoreDialog({
  open,
  onOpenChange,
  items,
  onSwitchCompany,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: NavItem[];
  onSwitchCompany: () => void;
}) {
  const { signOut, mode, user } = useWorkspace();
  const row = "flex min-h-13 w-full items-center gap-3.5 rounded-control px-3 text-left font-semibold hover:bg-page";
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Mehr" description={user.email}>
      <nav aria-label="Weitere Bereiche" className="-mx-2">
        {items.map((item) => (
          <Link key={item.href} href={item.href} onClick={() => onOpenChange(false)} className={row}>
            <item.icon className="size-5.5 shrink-0 text-teal-700" aria-hidden="true" />
            <span className="min-w-0 py-2">
              <span className="block">{item.label}</span>
              {item.hint && <span className="block text-sm font-normal text-ink-2">{item.hint}</span>}
            </span>
          </Link>
        ))}
        <button
          type="button"
          className={row}
          onClick={() => {
            onOpenChange(false);
            onSwitchCompany();
          }}
        >
          <ChevronsUpDown className="size-5.5 text-teal-700" aria-hidden="true" />
          Unternehmen wechseln
        </button>
        <button type="button" className={cn(row, "mt-1 border-t border-line pt-1")} onClick={() => void signOut()}>
          <LogOut className="size-5.5 text-ink-2" aria-hidden="true" />
          {mode === "demo" ? "Demo beenden" : "Abmelden"}
        </button>
      </nav>
    </Dialog>
  );
}

function DemoNotice() {
  const { mode, signOut } = useWorkspace();
  if (mode !== "demo") return null;
  return (
    <div className="flex items-center justify-between gap-x-4 bg-mint-50 px-4 text-sm text-mint-700 sm:justify-center">
      <p className="py-1.5">
        <strong>Demo</strong> mit erfundenen Daten
        <span className="max-sm:hidden">. Alles bleibt in diesem Browser.</span>
      </p>
      <button type="button" onClick={() => void signOut()} className="min-h-11 font-bold underline underline-offset-3 sm:min-h-10">
        Demo beenden
      </button>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { company, user, mode, signOut } = useWorkspace();
  const findings = useFindings();
  const [companyOpen, setCompanyOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const openFindings = findings.data?.filter((finding) => finding.status === "open").length ?? 0;
  const secondary: NavItem[] = [NAV.reports, ...(company.projectsPlus ? [NAV.plus] : []), NAV.settings];
  const main: NavItem[] = [NAV.start, NAV.projects, NAV.findings, NAV.tasks];
  const moreActive = secondary.some((item) => isActive(pathname, item.href));

  return (
    <>
      <a href="#inhalt" className="sr-only z-50 rounded-control bg-surface px-4 py-3 font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Zum Inhalt springen
      </a>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-surface px-3 py-5 lg:flex">
        <Link href="/uebersicht" className="mb-5 px-2" aria-label="RechnungRadar AI, zur Startseite">
          <Logo />
        </Link>
        <CompanyButton onClick={() => setCompanyOpen(true)} className="mb-4 border border-line" />
        <nav aria-label="Hauptbereiche" className="flex-1 space-y-1 overflow-y-auto">
          {[...main, ...secondary].map((item) => (
            <SidebarLink key={item.href} item={item} badge={item === NAV.findings ? openFindings : 0} />
          ))}
        </nav>
        <div className="mt-4 flex items-center gap-2.5 border-t border-line pt-4 pl-1">
          <Avatar name={user.name} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{user.name}</span>
            <span className="block truncate text-sm text-ink-3">{user.email}</span>
          </span>
          <button
            type="button"
            onClick={() => void signOut()}
            aria-label={mode === "demo" ? "Demo beenden" : "Abmelden"}
            title={mode === "demo" ? "Demo beenden" : "Abmelden"}
            className="flex size-11 shrink-0 items-center justify-center rounded-control text-ink-2 hover:bg-page hover:text-ink"
          >
            <LogOut className="size-5" aria-hidden="true" />
          </button>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="border-b border-line bg-surface pt-[env(safe-area-inset-top)] lg:hidden">
          <div className="flex min-h-14 items-center gap-1 px-3">
            <Link href="/uebersicht" aria-label="Zur Startseite" className="p-1">
              <LogoMark />
            </Link>
            <CompanyButton onClick={() => setCompanyOpen(true)} className="flex-1" />
            <Link href="/einstellungen" aria-label="Einstellungen" className="flex size-11 items-center justify-center">
              <Avatar name={user.name} />
            </Link>
          </div>
        </header>
        <DemoNotice />
        <main id="inhalt" className="mx-auto w-full max-w-6xl px-4 pt-5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-10 lg:pt-10 lg:pb-16">
          {children}
        </main>
      </div>

      <nav aria-label="Hauptbereiche" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {main.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn("relative flex min-h-15 flex-col items-center justify-center gap-0.5 text-sm font-semibold", active ? "text-teal-700" : "text-ink-2")}
              >
                <Icon className="size-6" strokeWidth={active ? 2.3 : 1.8} aria-hidden="true" />
                {item.label}
                {item === NAV.findings && openFindings > 0 && (
                  <span className="tabular absolute top-1 left-1/2 ml-1.5 min-w-5 rounded-full bg-amber-500 px-1 text-center text-xs leading-5 font-bold text-ink">
                    {openFindings}
                    <span className="sr-only"> offene Hinweise</span>
                  </span>
                )}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={cn("flex min-h-15 flex-col items-center justify-center gap-0.5 text-sm font-semibold", moreActive ? "text-teal-700" : "text-ink-2")}
          >
            <Ellipsis className="size-6" strokeWidth={moreActive ? 2.3 : 1.8} aria-hidden="true" />
            Mehr
          </button>
        </div>
      </nav>

      <CompanyDialog open={companyOpen} onOpenChange={setCompanyOpen} />
      <MoreDialog open={moreOpen} onOpenChange={setMoreOpen} items={secondary} onSwitchCompany={() => setCompanyOpen(true)} />
    </>
  );
}
