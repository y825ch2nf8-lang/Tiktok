import type { ConnectionStatus } from "@/app/api/status/route";

/** Fragt den Server nach den verbundenen Diensten. Eigene Stelle, weil die Vorschau keinen Server hat. */
export async function loadConnectionStatus(): Promise<ConnectionStatus> {
  const response = await fetch("/api/status", { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Status ${response.status}`);
  return (await response.json()) as ConnectionStatus;
}
