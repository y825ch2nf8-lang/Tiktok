import { afterEach, describe, expect, it, vi } from "vitest";
import { readSupabaseConfig, safeNextPath } from "@/lib/config";
import { isForeignRequest } from "@/server/respond";

afterEach(() => vi.unstubAllEnvs());

const configure = (url: string, key: string) => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", key);
  return readSupabaseConfig();
};

describe("Ziel nach dem Anmelden", () => {
  it.each(["/projekte", "/berichte?zeitraum=12", "/einladung/abc123", "/login?weiter=//fremd.example"])("lässt %s zu", (path) => {
    expect(safeNextPath(path)).toBe(path);
  });

  it.each([
    null, "", "projekte", "https://fremd.example", "//fremd.example", "/\\fremd.example", "/\t/fremd.example", "javascript:alert(1)",
    // Diese werden erst beim Auflösen zu „//fremd.example“.
    "/.//fremd.example", "/x/..//fremd.example", "/%2e//fremd.example", "/..//fremd.example/login",
  ])("führt bei %j auf die Übersicht statt auf fremde Seiten", (path) => {
    expect(safeNextPath(path)).toBe("/uebersicht");
  });
});

describe("Supabase-Zugang", () => {
  it("nimmt Adresse und veröffentlichbaren Schlüssel an", () => {
    expect(configure("https://abc.supabase.co/", " sb_publishable_test ")).toEqual({
      supabase: { url: "https://abc.supabase.co", publishableKey: "sb_publishable_test" },
      supabaseProblem: null,
    });
  });

  it("erklärt, was fehlt oder falsch ist", () => {
    expect(configure("", "").supabaseProblem).toBe("Es ist noch keine Supabase-Verbindung eingerichtet.");
    expect(configure("https://abc.supabase.co", "").supabaseProblem).toContain("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
    expect(configure("", "sb_publishable_test").supabaseProblem).toContain("NEXT_PUBLIC_SUPABASE_URL");
    expect(configure("abc.supabase.co", "sb_publishable_test").supabaseProblem).toContain("keine gültige Adresse");
  });

  it("gibt einen geheimen Schlüssel niemals an den Browser weiter", () => {
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const token = (role: string) => `${part({ alg: "HS256" })}.${part({ role })}.unterschrift`;
    for (const key of ["sb_secret_nur-ein-test", token("service_role")]) {
      const result = configure("https://abc.supabase.co", key);
      expect(result.supabase).toBeNull();
      expect(result.supabaseProblem).toContain("geheimer Schlüssel");
      expect(result.supabaseProblem).not.toContain(key);
    }
    expect(configure("https://abc.supabase.co", token("anon")).supabaseProblem).toBeNull();
  });
});

describe("Anfragen an den Server", () => {
  const from = (site?: string) => isForeignRequest(new Request("https://app.example/api/pruefung", { method: "POST", headers: site ? { "Sec-Fetch-Site": site } : {} }));

  it("dürfen nicht von anderen Webseiten kommen", () => {
    expect(["same-origin", "none", undefined].map(from)).toEqual([false, false, false]);
    expect(["cross-site", "same-site"].map(from)).toEqual([true, true]);
  });
});
