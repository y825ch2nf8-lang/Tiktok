import { createProject, expect, goToStep, startDemo, test } from "../basis";

test("Projekt anlegen, bearbeiten, suchen und löschen", async ({ page }) => {
  await startDemo(page);

  // Der schnelle Knopf auf der Startseite öffnet dasselbe Formular, mit verständlichen Fehlern.
  await page.getByRole("button", { name: "Neues Projekt" }).filter({ visible: true }).click();
  await page.getByText("Weitere Angaben (freiwillig)").click();
  await page.getByLabel(/Stundensatz/).fill("viel");
  await page.getByText("Weitere Angaben (freiwillig)").click();
  await page.getByRole("button", { name: "Projekt anlegen" }).click();
  await expect(page.getByText("Bitte einen Projektnamen eingeben.")).toBeVisible();
  await expect(page.getByText("Bitte den Namen des Kunden eingeben.")).toBeVisible();
  // Ein Fehler im zugeklappten Teil klappt ihn auf.
  await expect(page.getByText("Bitte einen Betrag eingeben, zum Beispiel 62,00.")).toBeVisible();
  await page.getByRole("button", { name: "Schließen" }).click();

  await createProject(page, "Löschprobe Süd");
  await goToStep(page, "Projekt");
  await page.getByRole("button", { name: "Bearbeiten" }).click();
  const dialog = page.getByRole("dialog", { name: "Projekt bearbeiten" });
  await dialog.getByLabel("Projektname").fill("Löschprobe Nord");
  await dialog.getByLabel("Startdatum").fill("2026-11-02");
  await dialog.getByLabel("Status").selectOption("paused");
  await dialog.getByLabel("Beschreibung").fill("Nur für den Test");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Löschprobe Nord" })).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: "02.11.2026" })).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: "Pausiert" })).toBeVisible();

  // Die Suche findet ohne Rücksicht auf Umlaute und Groß-/Kleinschreibung.
  await page.goto("/projekte");
  await page.getByLabel("Projekt oder Kunde suchen").fill("loeschprobe");
  await expect(page.getByRole("status").filter({ hasText: /^1 Projekt$/ })).toBeVisible();
  await page.getByRole("link", { name: /Löschprobe Nord/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Löschprobe Nord" })).toBeVisible();

  await goToStep(page, "Projekt");
  await page.getByRole("button", { name: "Projekt löschen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Abbrechen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Löschprobe Nord" })).toBeVisible();
  await page.getByRole("button", { name: "Projekt löschen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Projekt löschen" }).click();
  await expect(page).toHaveURL(/\/projekte$/);
  await expect(page.getByText("Projekt gelöscht")).toBeVisible();
  await expect(page.getByRole("link", { name: /Löschprobe/ })).toHaveCount(0);
});

test("Projekte nach Prüfung und Status filtern", async ({ page }) => {
  await startDemo(page);
  await page.goto("/projekte");
  const shown = (text: string) => expect(page.getByRole("status").filter({ hasText: new RegExp(`^${text}$`) })).toBeVisible();
  const stage = page.getByRole("group", { name: "Nach Stand der Prüfung filtern" });
  await shown("7 Projekte");
  await stage.getByRole("button", { name: "Hinweise offen" }).click();
  await shown("3 Projekte");
  await expect(page.getByRole("link", { name: /Praxisumbau Albers/ })).toContainText("7 Hinweise zu prüfen");
  await stage.getByRole("button", { name: "Nicht geprüft" }).click();
  await shown("2 Projekte");
  await stage.getByRole("button", { name: "Geprüft", exact: true }).click();
  await shown("6 Projekte");
  await stage.getByRole("button", { name: "Alle" }).click();
  await page.getByLabel("Nach Status filtern").selectOption("paused");
  await shown("1 Projekt");
  await expect(page.getByRole("link", { name: /Dachgeschoss Ahornweg/ })).toContainText("Dokumente fehlen noch");

  // Eine Auswahl ohne Treffer führt mit einem Tippen zurück zu allen Projekten.
  await stage.getByRole("button", { name: "Geprüft", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Kein passendes Projekt" })).toBeVisible();
  await page.getByRole("button", { name: "Alle Projekte zeigen" }).click();
  await shown("7 Projekte");
});

test("Aufgabe aus einem Hinweis, abhaken und zurücknehmen", async ({ page }) => {
  await startDemo(page);
  await page.goto("/projekte/demo-cafe?schritt=hinweise");
  await page.getByRole("button", { name: "Aufgabe daraus machen" }).click();
  const dialog = page.getByRole("dialog", { name: "Neue Aufgabe" });
  await expect(dialog.getByLabel("Was ist zu tun?")).toHaveValue(/^Klären: /);
  await dialog.getByLabel("Was ist zu tun?").fill("Kundin wegen Beleuchtung anrufen");
  await dialog.getByLabel("Priorität").selectOption("high");
  await dialog.getByLabel(/Fällig am/).fill("2026-01-05");
  await dialog.getByRole("button", { name: "Aufgabe anlegen" }).click();
  await expect(page.getByText("Aufgabe angelegt")).toBeVisible();

  // Sie steht gleich darunter beim Projekt.
  await expect(page.getByRole("heading", { name: "Aufgaben zu diesem Projekt" })).toBeVisible();
  const checkbox = page.getByRole("checkbox", { name: "Kundin wegen Beleuchtung anrufen erledigt" });
  await expect(checkbox).not.toBeChecked();
  await checkbox.click();
  await expect(page.getByText("Erledigt (1)")).toBeVisible();
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(checkbox).not.toBeChecked();
});

test("fremde oder gelöschte Projekte werden erklärt, Unternehmen lassen sich wechseln", async ({ page }) => {
  await startDemo(page);
  await page.goto("/projekte/gibt-es-nicht");
  await expect(page.getByText("Dieses Projekt gibt es hier nicht")).toBeVisible();
  await page.getByRole("link", { name: "Zu den Projekten" }).click();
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
