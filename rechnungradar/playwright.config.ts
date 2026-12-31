import { defineConfig, devices } from "@playwright/test";
import { localKeys } from "./tests/lokale-supabase";

/**
 * Testet die gebaute App im echten Browser: vorher „npm run build“.
 * Demo-Tests laufen immer. Mit SUPABASE_TESTS=1 kommen Login und Team gegen die lokale Supabase dazu,
 * mit VORSCHAU_TESTS=1 laufen die Demo-Tests auch gegen die statische Vorschau (vorher „npm run vorschau“).
 */
const withSupabase = Boolean(process.env.SUPABASE_TESTS);
const withPreview = Boolean(process.env.VORSCHAU_TESTS);
const DEMO_PORT = 3100;
const CLOUD_PORT = 3000; // steht so in supabase/config.jsonc, damit Links in E-Mails stimmen
const AI_PORT = 3190;
const PREVIEW_PORT = 3200;

function cloudEnv(): Record<string, string> {
  const keys = localKeys();
  return {
    NEXT_PUBLIC_SUPABASE_URL: keys.API_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: keys.PUBLISHABLE_KEY,
    // Nachgebauter OpenAI-Server, siehe tests/e2e/openai-attrappe.mjs. Der Schlüssel ist erfunden.
    OPENAI_API_KEY: "nur-ein-test",
    OPENAI_BASE_URL: `http://127.0.0.1:${AI_PORT}/v1`,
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
const preview = {
  baseURL: `http://localhost:${PREVIEW_PORT}`,
  // Der PDF-Baukasten versucht zuerst eine data:-Adresse, die der Rahmen ablehnt. Danach rechnet er ohne sie weiter.
  erwartet: /data:application\/octet-stream/,
};

export default defineConfig<{ erwartet: RegExp | null }>({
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
    ...(withPreview
      ? [
          { name: "vorschau", testMatch: /(demo|vorschau)\/.*\.spec\.ts/, grepInvert: /nur mit Server/, use: { ...iPhone, ...preview } },
          { name: "vorschau-desktop", testMatch: /demo\/.*\.spec\.ts/, grepInvert: /nur mit Server/, use: { viewport: { width: 1360, height: 860 }, ...preview } },
        ]
      : []),
  ],
  webServer: [
    server(DEMO_PORT, { NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "", OPENAI_API_KEY: "" }),
    ...(withSupabase
      ? [
          { command: `node tests/e2e/openai-attrappe.mjs ${AI_PORT}`, url: `http://127.0.0.1:${AI_PORT}/v1/models/test`, reuseExistingServer: !process.env.CI },
          server(CLOUD_PORT, cloudEnv()),
        ]
      : []),
    ...(withPreview
      ? [{ command: `node tests/e2e/vorschau-server.mjs ${PREVIEW_PORT}`, url: `http://localhost:${PREVIEW_PORT}/login`, reuseExistingServer: !process.env.CI }]
      : []),
  ],
});
