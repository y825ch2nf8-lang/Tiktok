import type { Page } from "@playwright/test";
import { expect, test } from "../basis";

/**
 * Wie in Claude: ein fremder Rahmen ohne Browserspeicher und Cookies. Dateien speichert nicht die Seite, sondern der Rahmen.
 * Der Test merkt sich, was dort ankommt.
 */
async function openInFrame(page: Page, answer: "saved" | "declined" | "rate_limited") {
  await page.addInitScript((reply) => {
    const saved: string[] = [];
    const save = async ({ filename, data }: { filename: string; data: Blob }) => {
      if (reply !== "saved") throw Object.assign(new Error(reply), { code: reply });
      saved.push(`${filename} ${(await data.text()).slice(0, 4)}`);
    };
    Object.assign(window, { saved, claude: { use: () => Promise.resolve({ save }) } });
  }, answer);
  await page.goto("/rahmen");
  const app = page.frameLocator("iframe");
  await expect(app.getByRole("heading", { level: 1, name: "Übersicht" })).toBeVisible();
  const saved = () => page.frames()[1]?.evaluate(() => (window as unknown as { saved: string[] }).saved);
  return { app, saved };
}

test("läuft ohne Browserspeicher und gibt Dateien an Claude weiter", async ({ page }) => {
  const { app, saved } = await openInFrame(page, "saved");
  await app.getByRole("link", { name: "Projekte", exact: true }).click();
  await app.getByRole("link", { name: /Praxisumbau Albers/ }).click();
  for (const file of ["Angebot_AN-2026-118.pdf", "E-Mail_Empfang_und_Flur.eml", "Stundennachweis_Oktober.xlsx"]) {
    await app.getByRole("button", { name: new RegExp(file.replace(/\./g, "\\.")) }).click();
    const dialog = app.getByRole("dialog");
    await dialog.getByRole("button", { name: "Original" }).click();
    await expect(dialog.getByRole("button", { name: "Original" })).toBeEnabled({ timeout: 20_000 });
    await dialog.getByRole("button", { name: "Schließen" }).click();
  }

  await app.getByRole("tab", { name: /^KI-Prüfung/ }).click();
  await app.getByTestId("hinweis").first().getByRole("button").first().click();
  await app.getByRole("button", { name: "Bestätigen" }).click();
  await app.getByRole("tab", { name: "Rechnungsprüfung" }).click();
  await app.getByRole("button", { name: "Exportieren" }).click();
  await app.getByRole("button", { name: "Erstellen" }).click();
  await expect(app.getByText("Prüfbericht erstellt")).toBeVisible({ timeout: 20_000 });
  expect(await saved()).toEqual([
    "Angebot_AN-2026-118.pdf %PDF",
    expect.stringMatching(/^E-Mail_Empfang_und_Flur\.txt \w+/),
    expect.stringMatching(/^Stundennachweis_Oktober\.xlsx PK/),
    expect.stringMatching(/^Pruefbericht-Praxisumbau-Albers-.*\.pdf %PDF$/),
  ]);
});

test("sagt, wenn eine Datei nicht gespeichert wurde", async ({ page }) => {
  const { app } = await openInFrame(page, "rate_limited");
  await app.getByRole("button", { name: "Mehr" }).click();
  await app.getByRole("link", { name: "Berichte" }).click();
  await app.getByRole("button", { name: "Exportieren" }).click();
  await app.getByRole("button", { name: "Monatsübersicht speichern" }).click();
  await expect(app.getByText(/Es ist noch eine Nachfrage zum Speichern offen/)).toBeVisible();
  await expect(app.getByText("CSV-Datei erstellt")).toHaveCount(0);
});

test("meldet keinen Erfolg, wenn das Speichern abgebrochen wurde", async ({ page }) => {
  const { app } = await openInFrame(page, "declined");
  await app.getByRole("button", { name: "Mehr" }).click();
  await app.getByRole("link", { name: "Einstellungen" }).click();
  await app.getByRole("tab", { name: "Verbindungen" }).click();
  await expect(app.getByText("Diese Vorschau läuft ohne Server.", { exact: false })).toBeVisible();
  await app.getByRole("tab", { name: "Daten" }).click();
  await app.getByRole("button", { name: "Daten exportieren" }).click();
  await expect(app.getByRole("button", { name: "Daten exportieren" })).toBeEnabled();
  await expect(app.getByText("Daten exportiert")).toHaveCount(0);
});
