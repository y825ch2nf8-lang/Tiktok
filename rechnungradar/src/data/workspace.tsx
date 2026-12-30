"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Notice, Skeleton } from "@/components/ui/feedback";
import type { Company, Id, MemberRole } from "@/domain/types";
import type { Mode, PublicConfig } from "@/lib/config";
import { createRepository } from "./create-repository";
import { errorMessage, type Membership, type Repository, type SessionUser } from "./repository";

const ConfigContext = createContext<PublicConfig | null>(null);

export function ConfigProvider({ config, children }: { config: PublicConfig; children: ReactNode }) {
  return <ConfigContext.Provider value={config}>{children}</ConfigContext.Provider>;
}

export function usePublicConfig(): PublicConfig {
  const config = useContext(ConfigContext);
  if (!config) throw new Error("usePublicConfig braucht den ConfigProvider");
  return config;
}

/** Datenzugriff ohne Unternehmen, z. B. beim Anlegen des ersten Unternehmens. */
export function useRepository(mode: Mode): Repository {
  const config = usePublicConfig();
  return useMemo(() => createRepository(mode, config), [mode, config]);
}

interface Workspace {
  mode: Mode;
  repository: Repository;
  user: SessionUser;
  memberships: Membership[];
  company: Company;
  role: MemberRole;
  /** Inhaber und Verwaltung dürfen Unternehmen, Team und fremde Einträge verwalten. */
  canManage: boolean;
  switchCompany(companyId: Id): void;
  reloadSession(): Promise<void>;
  signOut(): Promise<void>;
}

const WorkspaceContext = createContext<Workspace | null>(null);

export function useWorkspace(): Workspace {
  const workspace = useContext(WorkspaceContext);
  if (!workspace) throw new Error("useWorkspace braucht den WorkspaceProvider");
  return workspace;
}

const storageKey = (mode: Mode) => `rr_company_${mode}`;

function readStoredCompany(mode: Mode): Id | null {
  try {
    return window.localStorage.getItem(storageKey(mode));
  } catch {
    return null;
  }
}

export function WorkspaceProvider({ mode, children }: { mode: Mode; children: ReactNode }) {
  const repository = useRepository(mode);
  const queryClient = useQueryClient();
  const router = useRouter();
  const [selected, setSelected] = useState<Id | null>(null);

  const session = useQuery({
    queryKey: ["session", mode],
    queryFn: () => repository.loadSession(),
    staleTime: 5 * 60_000,
  });

  const signOut = useCallback(async () => {
    await repository.signOut();
    queryClient.clear();
    // Voller Seitenwechsel: So bleibt garantiert nichts aus der alten Sitzung im Speicher.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  }, [repository, queryClient]);

  const memberships = session.data?.memberships;
  const wanted = selected ?? (typeof window === "undefined" ? null : readStoredCompany(mode));
  const active = memberships?.find((entry) => entry.company.id === wanted) ?? memberships?.[0];
  const needsCompany = memberships?.length === 0;

  useEffect(() => {
    if (needsCompany) router.replace("/onboarding");
  }, [needsCompany, router]);

  const value = useMemo<Workspace | null>(() => {
    if (!session.data || !active) return null;
    return {
      mode,
      repository,
      user: session.data.user,
      memberships: session.data.memberships,
      company: active.company,
      role: active.role,
      canManage: active.role !== "member",
      switchCompany: (companyId) => {
        setSelected(companyId);
        try {
          window.localStorage.setItem(storageKey(mode), companyId);
        } catch {
          // Ohne Speicher gilt die Auswahl nur bis zum Neuladen.
        }
      },
      reloadSession: async () => {
        await queryClient.invalidateQueries({ queryKey: ["session", mode] });
      },
      signOut,
    };
  }, [session.data, active, mode, repository, queryClient, signOut]);

  if (session.isError) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16">
        <Notice
          tone="error"
          title="Ihre Daten konnten nicht geladen werden"
          action={
            <>
              <Button size="sm" onClick={() => void session.refetch()} busy={session.isFetching}>
                Erneut versuchen
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void signOut()}>
                {mode === "demo" ? "Demo beenden" : "Abmelden"}
              </Button>
            </>
          }
        >
          {errorMessage(session.error)}
        </Notice>
      </main>
    );
  }

  if (!value) {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-8 lg:pl-72" role="status" aria-label="RechnungRadar wird geladen">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-72 w-full rounded-card" />
        <Skeleton className="h-40 w-full rounded-card" />
      </div>
    );
  }

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
