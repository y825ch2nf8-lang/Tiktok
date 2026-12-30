import { execFileSync } from "node:child_process";
import { defineConfig, devices } from "@playwright/test";

/**
 * Testet die gebaute App im echten Browser: vorher „npm run build“.
 * Demo-Tests laufen immer. Mit SUPABASE_TESTS=1 kommen Login und Team gegen die lokale Supabase dazu.
 */
const withSupabase = Boolean(process.env.SUPABASE_TESTS);
const DEMO_PORT = 3100;
const CLOUD_PORT = 3000; // steht so in supabase/config.jsonc, damit Links in E-Mails stimmen

function supabaseEnv(): Record<string, string> {
  const output = execFileSync("npx", ["supabase", "status", "-o", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    env: { ...process.env, DO_NOT_TRACK: "1", SUPABASE_TELEMETRY_DISABLED: "1" },
  });
  const keys = JSON.parse(output.slice(output.indexOf("{"))) as Record<string, string>;
  return {
    NEXT_PUBLIC_SUPABASE_URL: keys.API_URL ?? "",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: keys.PUBLISHABLE_KEY ?? "",
  };
}

const server = (port: number, env: Record<string, string>) => ({
  command: `npx next start -p ${port}`,
  url: `http://localhost:${port}/login`,
  env: { NEXT_TELEMETRY_DISABLED: "1", ...env },
  reuseExistingServer: !process.env.CI,
});

const { defaultBrowserType: _browser, ...iPhone } = devices["iPhone 14"];
const demo = { baseURL: `http://localhost:${DEMO_PORT}` };

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 3,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: [["list"]],
  use: { locale: "de-DE", timezoneId: "Europe/Berlin", screenshot: "only-on-failure", actionTimeout: 10_000 },
  projects: [
    { name: "handy", testMatch: /demo\/.*\.spec\.ts/, use: { ...iPhone, ...demo } },
    { name: "desktop", testMatch: /demo\/.*\.spec\.ts/, use: { viewport: { width: 1360, height: 860 }, ...demo } },
    ...(withSupabase
      ? [{ name: "konto", testMatch: /konto\/.*\.spec\.ts/, use: { ...iPhone, baseURL: `http://localhost:${CLOUD_PORT}` } }]
      : []),
  ],
  webServer: [
    server(DEMO_PORT, { NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "", OPENAI_API_KEY: "" }),
    ...(withSupabase ? [server(CLOUD_PORT, supabaseEnv())] : []),
  ],
});
