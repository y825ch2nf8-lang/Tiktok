import { execFileSync } from "node:child_process";

export interface LocalKeys {
  API_URL: string;
  PUBLISHABLE_KEY: string;
  SECRET_KEY: string;
  MAILPIT_URL: string;
  DB_URL: string;
}

/** Zugangsdaten der lokalen Testdatenbank. Sie gelten nur auf diesem Rechner. */
export function localKeys(): LocalKeys {
  // Über die Umgebung, damit Testprozesse die Werte erben und nicht jeder einzeln nachfragt.
  if (!process.env.RR_LOCAL_SUPABASE) {
    const output = execFileSync("npx", ["supabase", "status", "-o", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      env: { ...process.env, DO_NOT_TRACK: "1", SUPABASE_TELEMETRY_DISABLED: "1" },
    });
    process.env.RR_LOCAL_SUPABASE = output.slice(output.indexOf("{"));
  }
  return JSON.parse(process.env.RR_LOCAL_SUPABASE) as LocalKeys;
}
