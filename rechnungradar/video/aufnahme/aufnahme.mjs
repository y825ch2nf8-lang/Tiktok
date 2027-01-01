/**
 * Geht den echten Ablauf der App durch und nimmt ihn auf: Projekt anlegen, fünf Dokumente hinzufügen,
 * Prüfung starten, einen Hinweis bestätigen. Dazu einzelne Karten als Standbilder.
 *
 * Vorher im App-Ordner:  npm run build && npm start -- -p 3100
 * Dann hier:             node aufnahme/aufnahme.mjs breit handy
 * Mit --probe entstehen kleine, schnelle Aufnahmen zum Kontrollieren.
 */
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { Rekorder } from "./rekorder.mjs";

const HIER = path.dirname(fileURLToPath(import.meta.url));
const APP = process.env.APP ?? "http://localhost:3100";
const DOKUMENTE = path.join(HIER, "../../public/beispiele/kita");
const FPS = 30;

/** Reihenfolge wie im Sprechertext: PDF, Word, Excel, E-Mail. Zum Schluss die Rechnung. */
const DATEIEN = ["Angebot_AN-2026-126.pdf", "Auftrag_Gemeinde_Wolkenburg.docx", "Stundennachweis_Kita.xlsx", "E-Mail_Spiegel_und_Leitung.eml", "Schlussrechnung_RE-2026-211.pdf"];

const GERAETE = {
  breit: { viewport: { width: 1120, height: 700 }, deviceScaleFactor: 3 },
  handy: { viewport: { width: 390, height: 800 }, deviceScaleFactor: 4, isMobile: true, hasTouch: true },
};

const wahl = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const probe = process.argv.includes("--probe");

async function aufnehmen(browser, name) {
  const geraet = { ...GERAETE[name], ...(probe ? { deviceScaleFactor: 1 } : {}) };
  const amPc = !geraet.isMobile;
  const ziel = path.join(HIER, probe ? "../out/probe" : "../public/aufnahmen", name);
  await mkdir(ziel, { recursive: true });
  const breite = geraet.viewport.width * geraet.deviceScaleFactor;
  const hoehe = geraet.viewport.height * geraet.deviceScaleFactor;

  const context = await browser.newContext({ ...geraet, locale: "de-DE", timezoneId: "Europe/Berlin", colorScheme: "light" });
  await context.addCookies([{ name: "rr_mode", value: "demo", url: APP }]);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on("pageerror", (e) => console.log(`${name}: Fehler in der App: ${e.message}`));
  // Ein Tag nach der Schlussrechnung. So passen alle Datumsangaben zusammen.
  await page.clock.install({ time: new Date("2026-12-18T09:40:00+01:00") });
  await page.addInitScript(() => {
    // Der blinkende Textzeiger folgt keiner Uhr, die man anhalten kann.
    addEventListener("DOMContentLoaded", () => document.head.append(Object.assign(document.createElement("style"), { textContent: "* { caret-color: transparent !important }" })));
  });

  const r = await Rekorder.fuer(page, FPS);
  const film = (datei) => r.start(path.join(ziel, `${datei}.mp4`), breite, hoehe);
  const standbild = async (datei, was = page, optionen = {}) => {
    await r.fertigwerden();
    await was.screenshot({ path: path.join(ziel, `${datei}.png`), ...optionen });
  };
  // Das Dateifeld heißt genauso wie sein Knopf, deshalb nur echte Knöpfe.
  const knopf = (text, optionen) => page.getByRole("button", { name: text, ...optionen }).and(page.locator("button")).filter({ visible: true }).first();
  const fenster = page.getByRole("dialog");
  const karteUm = (element) => element.locator("xpath=ancestor::*[contains(@class,'rounded-card')][1]");

  /** Karten einzeln fotografieren, ohne die festen Leisten davor. */
  const ohneLeisten = async (was) => {
    const stil = await page.addStyleTag({ content: ".sticky, .fixed, header, nav { visibility: hidden !important }" });
    await was();
    await stil.evaluate((el) => el.remove());
  };

  await page.goto(`${APP}/uebersicht`);
  await page.getByText("Als Nächstes:").first().waitFor();
  await page.waitForTimeout(700);
  await r.anhalten();
  await r.fertigwerden();

  // 1. Projekt anlegen
  await film("1-projekt");
  await r.bild(4);
  await r.hinrollen(knopf("Neues Projekt"));
  await r.marke("start", { knopf: knopf("Neues Projekt") });
  await r.tippen("neu", knopf("Neues Projekt"));
  await r.bild(14);
  await r.marke("fenster", { fenster, name: page.getByLabel("Projektname"), kunde: page.getByLabel("Kundenname"), knopf: knopf("Projekt anlegen") });
  await r.schreibenIn(page.getByLabel("Projektname"), "Kita Wolkenburg");
  await r.schreibenIn(page.getByLabel("Kundenname"), "Gemeinde Wolkenburg");
  await r.bild(3);
  await r.marke("ausgefuellt", { fenster, knopf: knopf("Projekt anlegen") });
  await r.tippen("anlegen", knopf("Projekt anlegen"));
  await r.bild(8);
  await r.arbeiten(() => page.getByTestId("dateien").waitFor({ state: "attached" }));
  await r.bild(14);
  await r.marke("angelegt", { titel: page.getByRole("heading", { level: 1 }) });
  await r.stopp();

  // 2. Dokumente hinzufügen. Am PC hineingezogen, am Handy ausgewählt.
  const ablage = knopf("Dateien auswählen").locator("xpath=ancestor::div[contains(@class,'border-dashed')]");
  await r.fertigwerden();
  await film("2-dokumente");
  await r.bild(4);
  await r.hinrollen(knopf("Dateien auswählen"));
  await r.marke("leer", { ablage, knopf: knopf("Dateien auswählen"), titel: page.getByRole("heading", { level: 2 }).first() });
  if (amPc) {
    const inhalt = await Promise.all(DATEIEN.map(async (name) => ({ name, daten: (await readFile(path.join(DOKUMENTE, name))).toString("base64") })));
    const griff = await page.evaluateHandle((dateien) => {
      const uebergabe = new DataTransfer();
      for (const { name, daten } of dateien) uebergabe.items.add(new File([Uint8Array.from(atob(daten), (z) => z.charCodeAt(0))], name));
      return uebergabe;
    }, inhalt);
    await ablage.dispatchEvent("dragover", { dataTransfer: griff });
    await r.bild(10);
    await r.marke("darueber", { ablage });
    await ablage.dispatchEvent("drop", { dataTransfer: griff });
  } else {
    await r.tippen("auswaehlen", knopf("Dateien auswählen"));
    await r.bild(4);
    await page.getByTestId("dateien").setInputFiles(DATEIEN.map((d) => path.join(DOKUMENTE, d)));
  }
  await r.bild(14);
  await r.marke("liest", { fenster });
  await r.arbeiten(() => fenster.getByText("Erkannt als").nth(DATEIEN.length - 1).waitFor({ state: "attached" }));
  await r.bild(3);
  const zeilen = fenster.getByRole("listitem");
  const liste = fenster.locator("ul").locator("xpath=..");
  const zeilenkaesten = () => Object.fromEntries(DATEIEN.map((_, i) => [`zeile${i + 1}`, zeilen.nth(i)]));
  await r.marke("erkannt", { fenster, liste, knopf: knopf("5 Dokumente speichern"), ...zeilenkaesten() });
  // Die Liste rollt so weit, dass Tabelle und E-Mail zu sehen sind.
  const dritte = await zeilen.nth(2).boundingBox();
  const oben = await liste.boundingBox();
  await r.rollen(dritte.y - oben.y - 12, 16, liste);
  await r.marke("weiter-unten", { fenster, liste, knopf: knopf("5 Dokumente speichern"), ...zeilenkaesten() });
  await r.tippen("speichern", knopf("5 Dokumente speichern"));
  await r.bild(4);
  await r.arbeiten(() => page.getByRole("heading", { name: "Die Dokumente sind da" }).waitFor());
  await r.bild(16);
  await r.marke("gespeichert", { titel: page.getByRole("heading", { name: "Die Dokumente sind da" }), knopf: knopf("Weiter zur KI-Prüfung") });
  await r.stopp();

  // 3. Prüfung starten
  await knopf("Weiter zur KI-Prüfung").click();
  await r.arbeiten(() => knopf("KI-Prüfung starten").waitFor());
  await r.fertigwerden();
  const vergleich = karteUm(page.getByText("Angebot oder Auftrag", { exact: true }).filter({ visible: true }).first());
  if (name === "handy") await ohneLeisten(() => standbild("karte-vergleich", vergleich));
  await film("3-pruefung");
  await r.bild(4);
  await r.marke("bereit", { titel: page.getByRole("heading", { name: "KI-Prüfung starten" }), knopf: knopf("KI-Prüfung starten"), liste: page.locator("main ul").first() });
  await r.tippen("starten", knopf("KI-Prüfung starten"));
  await r.bild(6);
  const laeuft = page.getByRole("status", { name: "Die Prüfung läuft" });
  await r.marke("laeuft", { titel: page.getByRole("heading", { name: "Ihre Dokumente werden verglichen" }), karte: laeuft.locator("xpath=.."), liste: laeuft });
  await r.bild(74);
  await r.marke("fast", {});
  await r.arbeiten(() => page.getByTestId("gefunden").waitFor());
  const karte = karteUm(page.getByTestId("gefunden"));
  const ergebnis = {
    titel: page.getByRole("heading", { name: "4 Hinweise gefunden" }),
    betrag: page.getByTestId("gefunden"),
    karte,
    radar: karte.locator("svg").first(),
    punkt: karte.getByRole("button", { name: /^11 Stunden nicht berechnet, 649/ }),
    knopf: knopf("Hinweise prüfen"),
  };
  await r.bild(2);
  await r.marke("gefunden", ergebnis);
  // Gleich weiterrollen, damit der ganze Radar frei steht, während die Punkte aufleuchten.
  const radar = await ergebnis.radar.boundingBox();
  const leisteOben = (await ergebnis.knopf.locator("xpath=ancestor::div[contains(@class,'sticky')][1]").boundingBox()).y;
  await r.rollen(Math.max(0, radar.y + radar.height + 20 - leisteOben), 18);
  await r.bild(30);
  await r.marke("radar", ergebnis);
  await r.stopp();

  // 4. Den ersten Hinweis lesen und bestätigen
  await knopf("Hinweise prüfen").click();
  await r.arbeiten(() => page.getByRole("heading", { name: "Hinweis 1 von 4" }).waitFor());
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await r.fertigwerden();
  const antwort = (frage) => page.locator("dl > div").filter({ hasText: frage });
  const teile = {
    kopf: page.getByRole("heading", { name: "11 Stunden nicht berechnet" }),
    gefunden: antwort("Was wurde gefunden?"),
    stelle: antwort("In welchem Dokument steht es?"),
    betrag: antwort("Welcher Betrag könnte betroffen sein?"),
    sicherheit: antwort("Wie sicher ist die Einschätzung?"),
    bestaetigen: knopf("Bestätigen", { exact: true }),
    ablehnen: knopf("Ablehnen", { exact: true }),
    unklar: knopf("Unklar", { exact: true }),
  };
  const leiste = teile.bestaetigen.locator("xpath=ancestor::div[contains(@class,'sticky')][1]");
  await film("4-hinweis");
  await r.bild(4);
  await r.marke("hinweis", { ...teile, leiste });
  // Bis die Fundstelle, danach bis Betrag und Sicherheit frei über der Leiste stehen.
  const frei = async (element) => {
    const kasten = await element.boundingBox();
    const unten = (await leiste.boundingBox()).y;
    return Math.max(0, kasten.y + kasten.height + 18 - unten);
  };
  await r.rollen(await frei(teile.stelle), 18);
  await r.marke("stelle", { ...teile, leiste });
  await r.rollen(await frei(teile.sicherheit), 20);
  await r.marke("sicherheit", { ...teile, leiste });
  await r.tippen("bestaetigen", teile.bestaetigen);
  await r.bild(3);
  await r.arbeiten(() => page.getByRole("heading", { name: "Hinweis 2 von 4" }).waitFor());
  await r.bild(40);
  await r.marke("naechster", { titel: page.getByRole("heading", { name: "Hinweis 2 von 4" }), meldung: page.getByText("Bestätigt: 649,00 €") });
  await r.stopp();

  if (name !== "handy") return context.close();

  // Einzelne Karten für die Nahaufnahmen: die drei Antworten, das fertige Ergebnis, die Projektliste.
  await page.clock.resume();
  await knopf("Vorheriger Hinweis").click();
  await teile.kopf.waitFor();
  await ohneLeisten(async () => {
    for (const teil of ["stelle", "betrag", "sicherheit"]) await standbild(`antwort-${teil}`, teile[teil]);
  });
  for (const [titel, entscheidung] of [
    ["Klemmschutz an Türen montieren", "Bestätigen"],
    ["Wandfliesen verlegen", "Ablehnen"],
    ["Zusatzwunsch: Spiegel", "Bestätigen"],
  ]) {
    const offen = page.getByRole("heading", { level: 3, name: titel });
    if (!(await offen.isVisible())) await knopf("Nächster Hinweis").click();
    await offen.waitFor();
    await knopf(entscheidung, { exact: true }).click();
    await page.waitForTimeout(400);
  }
  await page.getByRole("heading", { name: "Fertig geprüft" }).waitFor();
  await page.clock.fastForward(12_000);
  await ohneLeisten(() => standbild("karte-ergebnis", karteUm(page.getByTestId("bestaetigt"))));
  await page.goto(`${APP}/projekte`);
  await page.getByText("Praxisumbau Albers").first().waitFor();
  await page.waitForTimeout(900);
  await ohneLeisten(() => standbild("karte-projekte", karteUm(page.getByText("Praxisumbau Albers").first())));
  await context.close();
  console.log(`${name}: fertig`);
}

const browser = await chromium.launch({ args: ["--force-color-profile=srgb", "--hide-scrollbars"] });
const start = Date.now();
const ergebnisse = await Promise.allSettled((wahl.length ? wahl : Object.keys(GERAETE)).map((name) => aufnehmen(browser, name).catch((e) => Promise.reject(new Error(`${name}: ${e.stack}`)))));
for (const e of ergebnisse) if (e.status === "rejected") console.error(e.reason.message);
await browser.close();
if (ergebnisse.some((e) => e.status === "rejected")) process.exitCode = 1;
console.log(`${Math.round((Date.now() - start) / 1000)} s`);
