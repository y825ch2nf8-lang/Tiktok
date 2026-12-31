import { contentOf, expect, startDemo, test } from "../basis";

test("Profil, Unternehmen und Zusatzmodul ändern", async ({ page }) => {
  await startDemo(page);
  await page.goto("/einstellungen");
  const profile = page.locator("form").filter({ has: page.getByLabel("Name", { exact: true }) });
  await profile.getByLabel("Name", { exact: true }).fill("Jana Berger-Klein");
  await profile.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Gespeichert")).toBeVisible();
  await page.getByLabel("Name des Unternehmens").fill("Berger Ausbau GmbH");
  await page.locator("form").filter({ has: page.getByLabel("Name des Unternehmens") }).getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("button", { name: /Berger Ausbau GmbH/ })).toBeVisible();

  await page.getByRole("checkbox", { name: /Projects Plus/ }).click();
  await expect(page.getByText("Projects Plus ist ausgeschaltet")).toBeVisible();
  await page.goto("/projects-plus");
  await page.getByRole("button", { name: "Projects Plus einschalten" }).click();
  await expect(page.getByRole("tab", { name: "Projektstatus" })).toBeVisible();
  await page.goto("/projects-plus?ansicht=team");
  await expect(page.getByText("Jana Berger-Klein").filter({ visible: true }).first()).toBeVisible();
});

test("Team: Rolle ändern, einladen, widerrufen, entfernen", async ({ page }) => {
  await startDemo(page);
  await page.goto("/einstellungen?bereich=team");
  await page.getByLabel("Rolle von Selin Yilmaz").selectOption({ label: "Verwaltung" });
  await expect(page.getByText("Selin Yilmaz: Verwaltung")).toBeVisible();

  await page.getByRole("button", { name: "Einladen" }).click();
  await page.getByRole("dialog").getByLabel(/E-Mail-Adresse/).fill("keine-adresse");
  await page.getByRole("dialog").getByRole("button", { name: "Link erstellen" }).click();
  await expect(page.getByText("Bitte eine gültige E-Mail-Adresse eingeben oder das Feld leer lassen.")).toBeVisible();
  await page.getByRole("dialog").getByLabel(/E-Mail-Adresse/).fill("neu@beispiel.example");
  await page.getByRole("dialog").getByRole("button", { name: "Link erstellen" }).click();
  await expect(page.getByRole("textbox", { name: "Einladungslink" })).toHaveValue(/\/einladung\/[a-z0-9]{40,}$/);
  await expect(page.getByText("In der Demo kann niemand beitreten")).toBeVisible();
  await page.getByRole("button", { name: "Fertig" }).click();
  await expect(page.getByText("neu@beispiel.example")).toBeVisible();
  await page.getByRole("button", { name: "Widerrufen" }).click();
  await expect(page.getByText("neu@beispiel.example")).toHaveCount(0);

  await page.getByRole("button", { name: "Tom Reuter aus dem Unternehmen entfernen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Entfernen" }).click();
  await expect(page.getByText("Tom Reuter hat keinen Zugriff mehr")).toBeVisible();
  await page.goto("/projects-plus?ansicht=team");
  await expect(page.getByRole("button", { name: /Noch niemand zuständig/ })).toContainText("2 Aufgaben");
});

test("Verbindungen zeigen ehrlich, was fehlt (nur mit Server)", async ({ page }) => {
  await startDemo(page);
  await page.goto("/einstellungen?bereich=verbindungen");
  await expect(page.getByText("Es ist noch keine Supabase-Verbindung eingerichtet.")).toBeVisible();
  await expect(page.getByText("Kein OpenAI-Schlüssel hinterlegt.")).toBeVisible();
  await expect(page.getByText("Nicht verbunden")).toHaveCount(2);
  await page.getByRole("button", { name: "Neu prüfen" }).click();
  await expect(page.getByText("Nicht verbunden")).toHaveCount(2);
  await page.getByText("Dienste einrichten (für die Technik)").click();
  await expect(page.getByText("OPENAI_API_KEY")).toBeVisible();
});

test("Daten: exportieren, Demo zurücksetzen, Unternehmen löschen ohne Sackgasse", async ({ page }) => {
  await startDemo(page);
  await page.goto("/einstellungen?bereich=daten");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Daten exportieren" }).click()]);
  const data = JSON.parse((await contentOf(download)).toString("utf8")) as { projects: unknown[]; documents: Array<{ text: string }> };
  expect(data.projects).toHaveLength(8);
  expect(data.documents.every((document) => document.text.length > 50)).toBe(true);

  await page.getByRole("button", { name: "Unternehmen löschen" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Endgültig löschen" }).click();
  await expect(dialog.getByText("Der Name stimmt nicht überein.")).toBeVisible();
  await dialog.getByLabel(/Zur Sicherheit eintippen/).fill("Berger Projektbau GmbH (Demo)");
  await dialog.getByRole("button", { name: "Endgültig löschen" }).click();
  await expect(page).toHaveURL(/\/uebersicht$/);
  await expect(page.getByRole("button", { name: /Hellblau/ })).toBeVisible();

  // Hier ist Jana nicht Inhaberin: Löschen wird gar nicht erst angeboten, verlassen geht.
  await page.goto("/einstellungen?bereich=daten");
  await page.getByRole("button", { name: "Unternehmen verlassen" }).click();
  await dialog.getByRole("button", { name: "Verlassen" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByRole("button", { name: "Beispieldaten wiederherstellen" }).click();
  await expect(page.getByRole("button", { name: /Berger Projektbau/ })).toBeVisible();

  await page.goto("/einstellungen?bereich=daten");
  await page.getByRole("button", { name: "Demo zurücksetzen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Zurücksetzen" }).click();
  await expect(page.getByText("Die Demo ist wieder im Ausgangszustand")).toBeVisible();
});
