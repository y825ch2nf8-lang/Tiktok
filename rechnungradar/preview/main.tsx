import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import AuthLayout from "@/app/(auth)/layout";
import NotFound from "@/app/not-found";
import { Providers } from "@/components/providers";
import { AppShell } from "@/components/shell/app-shell";
import { WorkspaceProvider } from "@/data/workspace";
import { LoginForm } from "@/features/auth/login-form";
import { OnboardingForm } from "@/features/auth/onboarding-form";
import { Dashboard } from "@/features/dashboard/dashboard";
import { InvoiceCheckPage } from "@/features/invoice-check/invoice-check-page";
import { PlusPage } from "@/features/plus/plus-page";
import { ProjectList } from "@/features/projects/project-list";
import { ProjectPage } from "@/features/projects/project-page";
import { ReportsPage } from "@/features/reports/reports-page";
import { SettingsPage } from "@/features/settings/settings-page";
import { TasksPage } from "@/features/tasks/tasks-page";
import type { PublicConfig } from "@/lib/config";
import { MessageBridge } from "./meldung";
import { useView } from "./router";
import "./preview.css";

/** Die Demo der App als einzelne Seite ohne Server. Bereiche und Daten sind dieselben wie in src/app. */
const config: PublicConfig = {
  supabase: null,
  supabaseProblem: "Diese Vorschau läuft ohne Server, darum gibt es hier keine Konten.",
  aiAvailable: false,
  demoAiAvailable: false,
};

function areaFor(path: string): ReactNode {
  const [, area, id] = (path.split("?")[0] ?? "").split("/");
  switch (area) {
    case "uebersicht":
      return <Dashboard />;
    case "projekte":
      return id ? <ProjectPage key={id} projectId={id} /> : <ProjectList />;
    case "rechnungspruefung":
      return <InvoiceCheckPage />;
    case "aufgaben":
      return <TasksPage />;
    case "berichte":
      return <ReportsPage />;
    case "projects-plus":
      return <PlusPage />;
    case "einstellungen":
      return <SettingsPage />;
    default:
      return null;
  }
}

function Screen({ path }: { path: string }) {
  if (path === "/" || path.startsWith("/login")) {
    return (
      <AuthLayout>
        <LoginForm next="/uebersicht" linkFailed={false} />
      </AuthLayout>
    );
  }
  if (path.startsWith("/onboarding")) {
    return (
      <AuthLayout>
        <OnboardingForm mode="demo" />
      </AuthLayout>
    );
  }
  const area = areaFor(path);
  if (!area) return <NotFound />;
  return (
    <WorkspaceProvider mode="demo">
      <AppShell>{area}</AppShell>
    </WorkspaceProvider>
  );
}

function Preview() {
  const { path, load } = useView();
  return (
    <Providers key={load} config={config}>
      <MessageBridge />
      <Screen path={path} />
    </Providers>
  );
}

const root = document.getElementById("app");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Preview />
    </StrictMode>,
  );
}
