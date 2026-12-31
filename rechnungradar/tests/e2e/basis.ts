import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test as base, type Download, type Page } from "@playwright/test";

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
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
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

export async function createProject(page: Page, name: string) {
  await page.goto("/projekte");
  await page.getByRole("button", { name: "Neues Projekt" }).click();
  const dialog = page.getByRole("dialog", { name: "Neues Projekt" });
  await dialog.getByLabel("Projektname").fill(name);
  await dialog.getByLabel("Kundenname").fill("Gemeinde Testdorf");
  await dialog.getByRole("button", { name: "Projekt anlegen" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

export async function uploadFiles(page: Page, files: string[]) {
  await page.getByRole("button", { name: /^(Dokumente hinzufügen|Hinzufügen)$/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "Dokumente hinzufügen" });
  await dialog.getByTestId("dateien").setInputFiles(files);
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
