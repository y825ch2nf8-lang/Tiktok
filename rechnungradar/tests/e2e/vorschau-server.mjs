/**
 * Liefert preview/dist für die Browser-Tests aus, mit einer ähnlich strengen Sicherheitsrichtlinie wie der Rahmen in Claude.
 * Die Vorschau kennt keine eigenen Adressen. Damit dieselben Tests wie für die App laufen,
 * überträgt der eingefügte Vorspann die Adresse in beide Richtungen.
 */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

const DIST = new URL("../../preview/dist", import.meta.url).pathname;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".ttf": "font/ttf" };
const POLICY = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob:",
  "connect-src 'self' data: blob:",
].join("; ");
const BRIDGE = `<script>
  sessionStorage.setItem("rr_vorschau_adresse", location.pathname + location.search);
  for (const name of ["pushState", "replaceState"]) {
    const original = history[name].bind(history);
    history[name] = (state, title) => original(state, title, state.path);
  }
</script>`;
/** Eine Seite, die die Vorschau wie Claude in einem gesperrten Rahmen zeigt: ohne Speicher, ohne Cookies, ohne Downloads. */
const FRAME = `<!doctype html><title>Rahmen</title><style>body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style>
<iframe sandbox="allow-scripts allow-forms" src="/rahmen/app"></iframe>`;

createServer(async (request, response) => {
  const path = normalize(new URL(request.url ?? "/", "http://intern").pathname);
  if (path === "/rahmen") return void response.writeHead(200, { "Content-Type": TYPES[".html"] }).end(FRAME);
  const isFile = path.startsWith("/assets/");
  try {
    let body = await readFile(join(DIST, isFile ? path : "index.html"));
    if (!isFile) body = body.toString("utf8").replaceAll('"./assets/', '"/assets/').replace("<head>", `<head>${path === "/rahmen/app" ? "" : BRIDGE}`);
    // Ein gesperrter Rahmen gilt als fremde Herkunft und braucht für Skripte und Schriften diese Erlaubnis.
    response.writeHead(200, {
      "Content-Type": TYPES[isFile ? extname(path) : ".html"] ?? "application/octet-stream",
      "Content-Security-Policy": POLICY,
      "Access-Control-Allow-Origin": "*",
    });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(Number(process.argv[2] ?? 3200));
