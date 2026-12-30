import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { WorkspaceProvider } from "@/data/workspace";
import { getMode } from "@/server/supabase";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const mode = await getMode();
  if (!mode) redirect("/login");
  return (
    <WorkspaceProvider key={mode} mode={mode}>
      <AppShell>{children}</AppShell>
    </WorkspaceProvider>
  );
}
