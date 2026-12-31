import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test as base, type Download, type FrameLocator, type Locator, type Page } from "@playwright/test";

/** Jeder Test schlägt fehl, wenn die Seite dabei einen Fehler in die Konsole schreibt. Ausnahmen stehen in „erwartet“. */
export const test = base.extend<{ konsole: string[]; erwartet: RegExp | null }>({
  erwartet: [null, { option: true }],
  konsole: [
    async ({ page, erwartet }, use) => {
      const problems: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error" && !erwartet?.test(message.text())) problems.push(message.text());
      });
      page.on("pageerror", (error) => problems.push(error.message));
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 700;

export async function startDemo(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Demo starten" }).click();
  await expect(page.getByTestId("naechster-schritt")).toBeVisible();
  await expect(page).toHaveURL(/\/uebersicht$/);
}

/** Pfade der mitgelieferten Beispieldokumente, z. B. sample("kita", "Angebot_AN-2026-126.pdf"). */
export const sample = (folder: string, ...names: string[]) => names.map((name) => join("public", "beispiele", folder, name));

export const KITA_FILES = sample(
  "kita",
  "Angebot_AN-2026-126.pdf",
  "Auftrag_Gemeinde_Wolkenburg.docx",
  "E-Mail_Spiegel_und_Leitung.eml",
  "Schlussrechnung_RE-2026-211.pdf",
  "Stundennachweis_Kita.xlsx",
);

/** Der Weg in vier Schritten oben im Projekt. */
type Step = "Projekt" | "Dokumente" | "KI-Prüfung" | "Hinweise";
const steps = (page: Page | FrameLocator) => page.getByRole("list", { name: "Schritte" });
export const currentStep = (page: Page | FrameLocator) => steps(page).locator("[aria-current=step]");
export const goToStep = (page: Page | FrameLocator, step: Step) => steps(page).getByRole("button", { name: step }).click();

/** Schritt 1. Danach steht man von selbst in Schritt 2. */
export async function createProject(page: Page, name: string) {
  await page.goto("/projekte");
  await page.getByRole("button", { name: "Neues Projekt" }).click();
  const dialog = page.getByRole("dialog", { name: "Neues Projekt" });
  await dialog.getByLabel("Projektname").fill(name);
  await dialog.getByLabel("Kundenname").fill("Gemeinde Testdorf");
  await dialog.getByRole("button", { name: "Projekt anlegen" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(currentStep(page)).toContainText("Dokumente");
}

/** Schritt 2: Dateien über den sichtbaren Knopf auswählen. Das Fenster zeigt, was erkannt wurde, gespeichert wird erst danach. */
export async function uploadFiles(page: Page, files: string[]) {
  const button = page.locator("button").filter({ hasText: /^(Dateien auswählen|Weitere Dateien)$/ }).first();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button.click()]);
  await chooser.setFiles(files);
  const dialog = page.getByRole("dialog", { name: "Dokumente hinzufügen" });
  const save = dialog.getByRole("button", { name: `${files.length} ${files.length === 1 ? "Dokument" : "Dokumente"} speichern` });
  await expect(save).toBeEnabled({ timeout: 20_000 });
  return { dialog, save };
}

export const contentOf = async (download: Download) => readFile(await download.path());

/** Nichts darf seitlich aus dem Bild ragen. */
export async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Der Knopf ist ohne Scrollen ganz zu sehen und nicht von der Menüleiste verdeckt. */
export async function expectInReach(target: Locator) {
  await expect(target).toBeInViewport({ ratio: 1 });
  const free = await target.evaluate((element) => {
    const { left, width, top, bottom } = element.getBoundingClientRect();
    return [top + 2, bottom - 2].every((y) => element.contains(document.elementFromPoint(left + width / 2, y)));
  });
  expect(free, "Der Knopf ist verdeckt").toBe(true);
}
