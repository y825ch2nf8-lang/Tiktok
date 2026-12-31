/**
 * Liefert preview/dist für die Browser-Tests aus, mit derselben Sicherheitsrichtlinie wie der Rahmen in Claude.
 * Die Vorschau kennt keine eigenen Adressen. Damit dieselben Tests wie für die App laufen,
 * überträgt der eingefügte Vorspann die Adresse in beide Richtungen.
 */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

const DIST = new URL("../../preview/dist", import.meta.url).pathname;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".ttf": "font/ttf" };
const POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data: blob:",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "connect-src 'self' blob:",
  "worker-src 'self' blob:",
  "frame-src 'self' data: blob:",
  "form-action 'self'",
  "object-src 'none'",
  "base-uri 'self'",
].join("; ");
const BRIDGE = `<script>
  sessionStorage.setItem("rr_vorschau_adresse", location.pathname + location.search);
  for (const name of ["pushState", "replaceState"]) {
    const original = history[name].bind(history);
    history[name] = (state, title) => original(state, title, state.path);
  }
</script>`;
/**
 * Zeigt die Vorschau wie Claude in einem fremden Rahmen: eigene Herkunft, keine Downloads, keine Fenster.
 * Mit ?ohne-speicher hat der Rahmen zusätzlich weder Browserspeicher noch Cookies.
 */
const frame = (port, withStorage) => `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>Rahmen</title>
<style>body{margin:0}iframe{border:0;width:100vw;height:100dvh;display:block}</style>
<iframe sandbox="allow-scripts allow-forms allow-pointer-lock${withStorage ? " allow-same-origin" : ""}" src="http://127.0.0.1:${port}/rahmen/app"></iframe>`;
const PORT = Number(process.argv[2] ?? 3200);

createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", "http://intern");
  const path = normalize(url.pathname);
  if (path === "/rahmen") return void response.writeHead(200, { "Content-Type": TYPES[".html"] }).end(frame(PORT, !url.searchParams.has("ohne-speicher")));
  const isFile = path.startsWith("/assets/");
  try {
    let body = await readFile(join(DIST, isFile ? path : "index.html"));
    if (!isFile) body = body.toString("utf8").replaceAll('"./assets/', '"/assets/').replace("<head>", `<head>${path === "/rahmen/app" ? "" : BRIDGE}`);
    // Ohne Browserspeicher gilt der Rahmen als fremde Herkunft und braucht für Skripte und Schriften diese Erlaubnis.
    response.writeHead(200, {
      "Content-Type": TYPES[isFile ? extname(path) : ".html"] ?? "application/octet-stream",
      "Content-Security-Policy": POLICY,
      "Access-Control-Allow-Origin": "*",
    });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(PORT);
