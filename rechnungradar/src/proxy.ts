import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { MODE_COOKIE, readSupabaseConfig } from "@/lib/config";

/** Diese Bereiche brauchen eine Anmeldung oder den Demo-Modus. */
const PROTECTED = /^\/(?:uebersicht|projekte|rechnungspruefung|aufgaben|berichte|projects-plus|einstellungen|onboarding)(?:\/|$)/;
/** Einladungen gelten für echte Konten, auch wenn im selben Browser die Demo läuft. */
const ACCOUNT_ONLY = /^\/einladung(?:\/|$)/;

function contentSecurityPolicy(nonce: string, supabaseUrl: string | null, https: boolean): string {
  const isDev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    // wasm-unsafe-eval: Der PDF-Bericht rechnet sein Layout mit WebAssembly. Es erlaubt kein eval().
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    `connect-src 'self' data: blob:${supabaseUrl ? ` ${supabaseUrl}` : ""}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export async function proxy(request: NextRequest) {
  const { supabase } = readSupabaseConfig();
  const nonce = btoa(crypto.randomUUID());
  const https = request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
  const csp = contentSecurityPolicy(nonce, supabase?.url ?? null, https);

  const pass = () => {
    const headers = new Headers(request.headers);
    headers.set("x-nonce", nonce);
    headers.set("Content-Security-Policy", csp);
    return NextResponse.next({ request: { headers } });
  };

  let response = pass();
  let signedIn = false;

  if (supabase) {
    const client = createServerClient(supabase.url, supabase.publishableKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (items, headers) => {
          for (const { name, value } of items) request.cookies.set(name, value);
          response = pass();
          for (const { name, value, options } of items) response.cookies.set(name, value, options);
          // Antworten mit frischen Anmeldedaten dürfen nirgends zwischengespeichert werden.
          for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
        },
      },
    });
    // Erneuert abgelaufene Sitzungen. Zwischen createServerClient und getClaims darf nichts stehen.
    try {
      const { data } = await client.auth.getClaims();
      signedIn = Boolean(data?.claims.sub);
    } catch {
      signedIn = false;
    }
  }

  const { pathname, search } = request.nextUrl;
  const demo = request.cookies.get(MODE_COOKIE)?.value === "demo";
  const blocked = (PROTECTED.test(pathname) && !demo && !signedIn) || (ACCOUNT_ONLY.test(pathname) && !signedIn);

  if (blocked) {
    const target = request.nextUrl.clone();
    target.pathname = "/login";
    target.search = pathname === "/uebersicht" ? "" : `?weiter=${encodeURIComponent(pathname + search)}`;
    const redirect = NextResponse.redirect(target);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    response = redirect;
  }

  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|beispiele/|fonts/|icons/|icon\\.svg|apple-icon|manifest\\.webmanifest|favicon\\.ico).*)"],
};
