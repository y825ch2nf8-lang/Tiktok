import type { Page } from "@playwright/test";
import { currentStep, expect, goToStep, test } from "../basis";

/**
 * Wie in Claude: ein fremder Rahmen. Dateien speichert nicht die Seite, sondern der Rahmen. Der Test merkt sich, was dort ankommt.
 * Ohne Speicher sind zusätzlich Browserspeicher und Cookies gesperrt.
 */
async function openInFrame(page: Page, { answer = "saved", storage = true }: { answer?: "saved" | "declined" | "rate_limited"; storage?: boolean } = {}) {
  await page.addInitScript((reply) => {
    const saved: string[] = [];
    const save = async ({ filename, data }: { filename: string; data: Blob }) => {
      if (reply !== "saved") throw Object.assign(new Error(reply), { code: reply });
      saved.push(`${filename} ${(await data.text()).slice(0, 4)}`);
    };
    Object.assign(window, { saved, claude: { use: () => Promise.resolve({ save }) } });
  }, answer);
  await page.goto(storage ? "/rahmen" : "/rahmen?ohne-speicher");
  const app = page.frameLocator("iframe");
  await expect(app.getByRole("heading", { level: 1, name: "RechnungRadar findet, was auf Ihrer Rechnung fehlt" })).toBeVisible();
  await app.getByRole("button", { name: "Demo starten" }).click();
  await expect(app.getByTestId("naechster-schritt")).toBeVisible();
  const saved = () => page.frames()[1]?.evaluate(() => (window as unknown as { saved: string[] }).saved);
  return { app, saved };
}

test("gibt Dateien an Claude weiter", async ({ page }) => {
  const { app, saved } = await openInFrame(page);
  await app.getByRole("link", { name: "Projekte", exact: true }).click();
  await app.getByRole("link", { name: /Praxisumbau Albers/ }).click();
  await goToStep(app, "Dokumente");
  for (const title of [/Angebot AN-2026-118/, /E-Mail vom 02\.10\.2026/, /Stundennachweis vom 12\.10\.2026/]) {
    await app.getByRole("button", { name: title }).click();
    const dialog = app.getByRole("dialog");
    const button = dialog.getByRole("button", { name: "Original herunterladen" });
    await button.click();
    await expect(button).toBeEnabled({ timeout: 20_000 });
    await dialog.getByRole("button", { name: "Schließen" }).click();
  }

  await app.getByRole("link", { name: "Hinweise", exact: false }).last().click();
  await app.getByRole("button", { name: "Exportieren" }).click();
  await app.getByRole("button", { name: "Erstellen" }).click();
  await expect(app.getByText("Prüfbericht erstellt")).toBeVisible({ timeout: 20_000 });
  expect(await saved()).toEqual([
    "Angebot_AN-2026-118.pdf %PDF",
    expect.stringMatching(/^E-Mail_Empfang_und_Flur\.txt \w+/),
    expect.stringMatching(/^Stundennachweis_Oktober\.xlsx PK/),
    expect.stringMatching(/^Pruefbericht-alle-Projekte-.*\.pdf %PDF$/),
  ]);
});

for (const storage of [true, false]) {
  test(`der ganze Ablauf klappt ${storage ? "im fremden Rahmen" : "auch ohne Browserspeicher"}`, async ({ page }) => {
    const { app } = await openInFrame(page, { storage });
    await app.getByRole("button", { name: "Neues Projekt" }).click();
    await app.getByLabel("Projektname").fill("Umbau im Rahmen");
    await app.getByLabel("Kundenname").fill("Gemeinde Testdorf");
    await app.getByRole("button", { name: "Projekt anlegen" }).click();
    await expect(currentStep(app)).toContainText("Dokumente");
    await app.getByRole("button", { name: "Beispieldokumente nehmen" }).click();
    await app.getByRole("button", { name: "5 Dokumente speichern" }).click({ timeout: 25_000 });
    await app.getByRole("button", { name: "Weiter zur KI-Prüfung" }).click();
    await app.getByRole("button", { name: "KI-Prüfung starten" }).click();
    await expect(app.getByRole("heading", { name: "4 Hinweise gefunden" })).toBeVisible();
    await app.getByRole("button", { name: "Hinweise prüfen" }).click();
    await app.getByRole("button", { name: "Bestätigen" }).click();
    await expect(app.getByRole("heading", { name: "Hinweis 2 von 4" })).toBeVisible();
    await expect(app.getByText("1 von 4 entschieden")).toBeVisible();

    // Die Startseite kennt den neuen Stand.
    await app.getByRole("link", { name: "Projekte", exact: true }).click();
    await expect(app.getByRole("link", { name: /Umbau im Rahmen/ })).toContainText("3 Hinweise zu prüfen");
    await app.getByRole("button", { name: "Demo beenden" }).first().click();
    await app.getByRole("button", { name: "Demo starten" }).click();
    await expect(app.getByTestId("naechster-schritt")).toBeVisible();
  });
}

test("sagt, wenn eine Datei nicht gespeichert wurde", async ({ page }) => {
  const { app } = await openInFrame(page, { answer: "rate_limited" });
  await app.getByRole("button", { name: "Mehr" }).click();
  await app.getByRole("link", { name: "Berichte" }).click();
  await app.getByRole("button", { name: "Exportieren" }).click();
  await app.getByRole("button", { name: "Monatsübersicht speichern" }).click();
  await expect(app.getByText(/Es ist noch eine Nachfrage zum Speichern offen/)).toBeVisible();
  await expect(app.getByText("CSV-Datei erstellt")).toHaveCount(0);
});

test("meldet keinen Erfolg, wenn das Speichern abgebrochen wurde", async ({ page }) => {
  const { app } = await openInFrame(page, { answer: "declined" });
  await app.getByRole("button", { name: "Mehr" }).click();
  await app.getByRole("link", { name: "Einstellungen" }).click();
  await app.getByRole("tab", { name: "Verbindungen" }).click();
  await expect(app.getByText("Diese Vorschau läuft ohne Server.", { exact: false })).toBeVisible();
  await app.getByRole("tab", { name: "Daten" }).click();
  await app.getByRole("button", { name: "Daten exportieren" }).click();
  await expect(app.getByRole("button", { name: "Daten exportieren" })).toBeEnabled();
  await expect(app.getByText("Daten exportiert")).toHaveCount(0);
});
