import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Nimmt eine Seite Bild für Bild auf, statt sie abzufilmen.
 * Die Uhr der Seite steht und rückt pro Bild genau eine Bilddauer weiter, Animationen ebenso.
 * Dadurch ist jedes Bild scharf und nichts ruckelt, egal wie langsam der Rechner ist.
 */
export class Rekorder {
  #page;
  #cdp;
  #fps;
  #film = null;
  #letztes = null;
  #zeit = 0;
  bilder = 0;
  marken = {};
  tipps = [];

  constructor(page, cdp, fps) {
    this.#page = page;
    this.#cdp = cdp;
    this.#fps = fps;
  }

  static async fuer(page, fps) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Animation.enable");
    return new Rekorder(page, cdp, fps);
  }

  /** Ab hier steht die Seite still und bewegt sich nur noch durch bild(). */
  async anhalten() {
    await this.#cdp.send("Animation.setPlaybackRate", { playbackRate: 0 });
    await this.#page.clock.pauseAt((await this.#page.evaluate(() => Date.now())) + 40);
  }

  /** Lässt echte Arbeit ablaufen (Dateien lesen, Seiten laden), ohne aufzunehmen. */
  async arbeiten(bis) {
    await this.#page.clock.resume();
    await bis();
    await this.#ruhe();
    await this.#page.clock.pauseAt((await this.#page.evaluate(() => Date.now())) + 40);
    await this.#ruhe();
  }

  /** Beendet laufende Übergänge sofort, zum Beispiel vor einem Standbild. */
  async fertigwerden() {
    for (let i = 0; i < 3; i++) {
      await this.#page.evaluate(() => {
        for (const a of document.getAnimations()) if (Number.isFinite(a.effect?.getComputedTiming().endTime)) a.finish();
      });
      await this.#ruhe();
    }
  }

  async start(datei, breite, hoehe) {
    await mkdir(path.dirname(datei), { recursive: true });
    this.bilder = 0;
    this.marken = {};
    this.tipps = [];
    const args = ["-y", "-v", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(this.#fps), "-i", "-"];
    // Farben sauber von JPEG (voller Bereich, BT.601) nach BT.709 umrechnen, sonst verschiebt sich das Türkis.
    args.push("-vf", `scale=${breite}:${hoehe}:in_range=pc:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p`);
    args.push("-c:v", "libx264", "-preset", "medium", "-crf", "12", "-g", "15", "-bf", "0", "-tune", "animation");
    args.push("-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv", "-movflags", "+faststart", datei);
    const prozess = spawn("ffmpeg", args, { stdio: ["pipe", "inherit", "inherit"] });
    const ende = new Promise((gut, schlecht) => prozess.on("close", (code) => (code === 0 ? gut() : schlecht(new Error(`ffmpeg endete mit ${code}`)))));
    this.#film = { prozess, ende, datei };
  }

  async stopp() {
    this.#film.prozess.stdin.end();
    await this.#film.ende;
    await writeFile(this.#film.datei.replace(/\.mp4$/, ".json"), JSON.stringify({ fps: this.#fps, bilder: this.bilder, marken: this.marken, tipps: this.tipps }, null, 2));
    this.#film = null;
  }

  /** Rückt alles um eine Bilddauer weiter und nimmt anzahl Bilder auf. */
  async bild(anzahl = 1, jeBild) {
    for (let i = 0; i < anzahl; i++) {
      this.#zeit += 1000 / this.#fps;
      const schritt = Math.floor(this.#zeit);
      this.#zeit -= schritt;
      await jeBild?.((i + 1) / anzahl);
      await this.#page.clock.runFor(schritt);
      await this.#ruhe();
      await this.#page.evaluate((dt) => {
        const eigene = (window.__eigeneZeit ??= new WeakMap());
        for (const a of document.getAnimations()) {
          if (a.playState === "finished") continue;
          const bisher = eigene.get(a);
          const jetzt = bisher === undefined ? 0 : bisher + dt;
          if (bisher === undefined) a.pause();
          eigene.set(a, jetzt);
          if (jetzt >= a.effect.getComputedTiming().endTime) a.finish();
          else a.currentTime = jetzt;
        }
      }, schritt);
      await this.#ruhe();
      this.#letztes = await this.#foto();
      await this.#schreiben(this.#letztes);
    }
  }

  /** Dasselbe Bild mehrmals. Längere Pausen entstehen erst im Schnitt. */
  async halten(anzahl) {
    for (let i = 0; i < anzahl; i++) await this.#schreiben(this.#letztes);
  }

  /** Merkt sich die Stelle im Film und wo die genannten Elemente gerade stehen (in CSS-Pixeln). */
  async marke(name, elemente = {}) {
    const kaesten = {};
    for (const [schluessel, element] of Object.entries(elemente)) kaesten[schluessel] = runden(await element.boundingBox());
    this.marken[name] = { bild: Math.max(0, this.bilder - 1), kaesten };
  }

  /** Drückt wirklich auf das Element: hinfahren, drücken, loslassen. Jeweils mit Bildern, damit man den gedrückten Zustand sieht. */
  async tippen(name, element, { vorher = 3, gedrueckt = 4 } = {}) {
    const kasten = await element.boundingBox();
    const x = kasten.x + kasten.width / 2;
    const y = kasten.y + kasten.height / 2;
    await this.#page.mouse.move(x, y);
    await this.bild(vorher);
    await this.#page.mouse.down();
    await this.bild(gedrueckt);
    this.tipps.push({ name, bild: this.bilder - 1, x: Math.round(x), y: Math.round(y), kasten: runden(kasten) });
    await this.#page.mouse.up();
    await this.#ruhe();
  }

  /** Tippt Text Zeichen für Zeichen, zwei Zeichen je Bild. */
  async schreibenIn(element, text, jeBild = 1) {
    await element.focus();
    for (let i = 0; i < text.length; i += jeBild) {
      await this.#page.keyboard.insertText(text.slice(i, i + jeBild));
      await this.bild();
    }
  }

  /** Rollt weich um die Strecke weiter. ziel = null rollt die ganze Seite, sonst das Element. */
  async rollen(strecke, anzahl, ziel = null) {
    const holen = (el) => (el ?? document.scrollingElement).scrollTop;
    const setzen = ([el, top]) => (el ?? document.scrollingElement).scrollTo({ top, behavior: "instant" });
    const griff = ziel ? await ziel.elementHandle() : null;
    const von = await this.#page.evaluate(holen, griff);
    await this.bild(anzahl, async (t) => {
      const weich = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      await this.#page.evaluate(setzen, [griff, von + strecke * weich]);
    });
  }

  /** Rollt so weit, dass das Element frei zwischen Kopfzeile und unterer Leiste steht. Ist es das schon, passiert nichts. */
  async hinrollen(element, { oben = 70, unten = 90, anzahl = 14 } = {}) {
    const kasten = await element.boundingBox();
    const hoehe = this.#page.viewportSize().height;
    const zuTief = kasten.y + kasten.height - (hoehe - unten);
    const zuHoch = oben - kasten.y;
    if (zuTief > 0) await this.rollen(Math.min(zuTief + 24, kasten.y - oben), anzahl);
    else if (zuHoch > 0) await this.rollen(-zuHoch, anzahl);
  }

  async #foto() {
    const { data } = await this.#cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 100, optimizeForSpeed: true, captureBeyondViewport: false });
    return Buffer.from(data, "base64");
  }

  async #schreiben(bild) {
    this.bilder++;
    if (!this.#film.prozess.stdin.write(bild)) await new Promise((weiter) => this.#film.prozess.stdin.once("drain", weiter));
  }

  /** Wartet, bis React fertig gezeichnet hat. MessageChannel läuft an der angehaltenen Uhr vorbei. */
  async #ruhe() {
    for (let i = 0; i < 3; i++)
      await this.#page.evaluate(
        () =>
          new Promise((fertig) => {
            const { port1, port2 } = new MessageChannel();
            port1.onmessage = () => fertig();
            port2.postMessage(0);
          }),
      );
  }
}

const runden = (k) => k && { x: Math.round(k.x * 10) / 10, y: Math.round(k.y * 10) / 10, b: Math.round(k.width * 10) / 10, h: Math.round(k.height * 10) / 10 };
