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
const PORT = Number(process.argv[2] ?? 3200);
// Ein Rahmen ohne eigene Herkunft kennt in Safari kein 'self', darum steht die Adresse zusätzlich da.
const SELF = `'self' http://127.0.0.1:${PORT}`;
const POLICY = [
  `default-src ${SELF}`,
  `script-src ${SELF} 'unsafe-inline' 'unsafe-eval' blob:`,
  `style-src ${SELF} 'unsafe-inline'`,
  `font-src ${SELF} data: blob:`,
  `img-src ${SELF} data: blob:`,
  `media-src ${SELF} data: blob:`,
  `connect-src ${SELF} blob:`,
  `worker-src ${SELF} blob:`,
  `frame-src ${SELF} data: blob:`,
  `form-action ${SELF}`,
  "object-src 'none'",
  `base-uri ${SELF}`,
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
