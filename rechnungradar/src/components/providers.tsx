"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { DataError } from "@/data/repository";
import { ConfigProvider } from "@/data/workspace";
import type { PublicConfig } from "@/lib/config";
import { ToastProvider } from "./ui/toast";

export function Providers({ config, children }: { config: PublicConfig; children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          // Nie auf „Netz ist wieder da“ warten: Die Demo braucht keines, und mit Konto ist eine klare Meldung besser als endloses Laden.
          mutations: { networkMode: "always" },
          queries: {
            networkMode: "always",
            refetchOnReconnect: true,
            staleTime: 30_000,
            // Fehlende Rechte werden durch Wiederholen nicht besser, Netzfehler oft schon.
            retry: (failures, error) => failures < 2 && !(error instanceof DataError && error.kind !== "offline" && error.kind !== "unknown"),
          },
        },
      }),
  );
  return (
    <ConfigProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>{children}</ToastProvider>
      </QueryClientProvider>
    </ConfigProvider>
  );
}
