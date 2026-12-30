import { createProject, expect, startDemo, test } from "../basis";

test("Projekt anlegen, bearbeiten, suchen und löschen", async ({ page }) => {
  await startDemo(page);

  // Der schnelle Knopf auf der Übersicht öffnet dasselbe Formular, mit verständlichen Fehlern.
  await page.getByRole("button", { name: "Neues Projekt" }).first().click();
  await page.getByRole("button", { name: "Projekt anlegen" }).click();
  await expect(page.getByText("Bitte einen Projektnamen eingeben.")).toBeVisible();
  await expect(page.getByText("Bitte den Namen des Kunden eingeben.")).toBeVisible();
  await page.getByRole("button", { name: "Schließen" }).click();

  await createProject(page, "Löschprobe Süd");
  await page.getByRole("button", { name: "Bearbeiten" }).click();
  const dialog = page.getByRole("dialog", { name: "Projekt bearbeiten" });
  await dialog.getByLabel("Projektname").fill("Löschprobe Nord");
  await dialog.getByLabel("Startdatum").fill("2026-11-02");
  await dialog.getByLabel("Status").selectOption("paused");
  await dialog.getByLabel("Beschreibung").fill("Nur für den Test");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Löschprobe Nord" })).toBeVisible();
  await expect(page.getByText("Start am 02.11.2026")).toBeVisible();
  await expect(page.getByText("Pausiert")).toBeVisible();

  // Die Suche findet ohne Rücksicht auf Umlaute und Groß-/Kleinschreibung.
  await page.goto("/projekte");
  await page.getByLabel("Projekt oder Kunde suchen").fill("loeschprobe");
  await expect(page.getByRole("status").filter({ hasText: "1 Projekt gefunden" })).toBeAttached();
  await page.getByRole("link", { name: /Löschprobe Nord/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Löschprobe Nord" })).toBeVisible();

  await page.getByRole("button", { name: "Projekt löschen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Abbrechen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Löschprobe Nord" })).toBeVisible();
  await page.getByRole("button", { name: "Projekt löschen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Projekt löschen" }).click();
  await expect(page).toHaveURL(/\/projekte$/);
  await expect(page.getByText("Projekt gelöscht")).toBeVisible();
  await expect(page.getByRole("link", { name: /Löschprobe/ })).toHaveCount(0);
});

test("Aufgabe aus einem Hinweis, abhaken und zurücknehmen", async ({ page }) => {
  await startDemo(page);
  await page.goto("/projekte/demo-cafe?ansicht=pruefung");
  const finding = page.getByTestId("hinweis").first();
  await finding.getByRole("button").first().click();
  await finding.getByRole("button", { name: "Aufgabe daraus machen" }).click();
  const dialog = page.getByRole("dialog", { name: "Neue Aufgabe" });
  await expect(dialog.getByLabel("Was ist zu tun?")).toHaveValue(/^Klären: /);
  await dialog.getByLabel("Was ist zu tun?").fill("Kundin wegen Beleuchtung anrufen");
  await dialog.getByLabel("Priorität").selectOption("high");
  await dialog.getByLabel(/Fällig am/).fill("2026-01-05");
  await dialog.getByRole("button", { name: "Aufgabe anlegen" }).click();
  await expect(page.getByText("Aufgabe angelegt")).toBeVisible();

  await page.getByRole("tab", { name: /Aufgaben/ }).click();
  // Auch der letzte Reiter ist auf dem Handy ganz zu sehen.
  await expect(page.getByRole("tab", { name: /Aufgaben/ })).toBeInViewport({ ratio: 1 });
  const checkbox = page.getByRole("checkbox", { name: "Kundin wegen Beleuchtung anrufen erledigt" });
  await expect(checkbox).not.toBeChecked();
  await checkbox.click();
  await expect(checkbox).toBeChecked();
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(checkbox).not.toBeChecked();
});

test("fremde oder gelöschte Projekte werden erklärt, Unternehmen lassen sich wechseln", async ({ page }) => {
  await startDemo(page);
  await page.goto("/projekte/gibt-es-nicht");
  await expect(page.getByText("Dieses Projekt gibt es hier nicht")).toBeVisible();

  await page.goto("/projekte");
  await expect(page.getByRole("link", { name: /Praxisumbau Albers/ })).toBeVisible();
  await page.getByRole("button", { name: /Berger Projektbau/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Hellblau/ }).click();
  await expect(page).toHaveURL(/\/uebersicht$/);
  await page.goto("/projekte");
  await expect(page.getByRole("heading", { level: 1, name: "Projekte" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Hellblau/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Praxisumbau Albers/ })).toHaveCount(0);
  await page.goto("/projekte/demo-albers");
  await expect(page.getByText("gehört zu einem anderen Unternehmen")).toBeVisible();
});
