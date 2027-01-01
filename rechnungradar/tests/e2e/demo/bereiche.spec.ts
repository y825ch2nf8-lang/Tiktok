import { contentOf, expect, expectInReach, expectNoSidewaysScroll, isPhone, startDemo, test } from "../basis";

const START = "Was fehlt noch auf Ihren Rechnungen?";

const PAGES = [
  ["/uebersicht", START],
  ["/projekte", "Projekte"],
  ["/projekte/demo-albers?schritt=projekt", "Praxisumbau Albers"],
  ["/projekte/demo-albers?schritt=dokumente", "Praxisumbau Albers"],
  ["/projekte/demo-albers?schritt=pruefung", "Praxisumbau Albers"],
  ["/projekte/demo-albers?schritt=hinweise", "Praxisumbau Albers"],
  ["/projekte/demo-ahornweg", "Dachgeschoss Ahornweg"],
  ["/projekte/demo-lindner", "Badsanierung Haus Lindner"],
  ["/rechnungspruefung", "Hinweise"],
  ["/aufgaben", "Aufgaben"],
  ["/berichte", "Berichte"],
  ["/projects-plus", "Projects Plus"],
  ["/projects-plus?ansicht=aufgaben", "Projects Plus"],
  ["/projects-plus?ansicht=dokumente", "Projects Plus"],
  ["/projects-plus?ansicht=team", "Projects Plus"],
  ["/projects-plus?ansicht=termine", "Projects Plus"],
  ["/einstellungen", "Einstellungen"],
  ["/einstellungen?bereich=team", "Einstellungen"],
  ["/einstellungen?bereich=verbindungen", "Einstellungen"],
  ["/einstellungen?bereich=daten", "Einstellungen"],
] as const;

test("jede Seite lädt ohne Fehler und passt in die Breite", async ({ page }) => {
  await startDemo(page);
  for (const [path, heading] of PAGES) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.locator("main [aria-busy=true]")).toHaveCount(0);
    await expectNoSidewaysScroll(page);
  }
});

test("Navigation erreicht alle Bereiche", async ({ page }) => {
  await startDemo(page);
  const navigation = page.getByRole("navigation", { name: "Hauptbereiche" }).filter({ visible: true });
  for (const [label, heading] of [["Projekte", "Projekte"], [/^Hinweise/, "Hinweise"], ["Aufgaben", "Aufgaben"], ["Start", START]] as const) {
    await navigation.getByRole("link", { name: label }).click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
  for (const label of ["Berichte", "Projects Plus", "Einstellungen"]) {
    if (isPhone(page)) {
      await navigation.getByRole("button", { name: "Mehr" }).click();
      await page.getByRole("dialog", { name: "Mehr" }).getByRole("link", { name: label }).click();
    } else {
      await navigation.getByRole("link", { name: label }).click();
    }
    await expect(page.getByRole("heading", { level: 1, name: label })).toBeVisible();
  }
});

test("ein leeres Unternehmen hat keine leeren Seiten", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("button", { name: /Berger Projektbau/ }).click();
  await page.getByRole("button", { name: "Weiteres Unternehmen anlegen" }).click();
  await page.getByLabel("Name des Unternehmens").fill("Neu GmbH");
  await page.getByRole("dialog").getByRole("button", { name: "Unternehmen anlegen" }).click();
  await expect(page.getByRole("button", { name: /Neu GmbH/ })).toBeVisible();

  // Jede Seite erklärt sich und bietet einen Weg weiter.
  for (const [path, heading, action] of [
    ["/uebersicht", "In vier Schritten zum Ergebnis", "Erstes Projekt anlegen"],
    ["/projekte", "Legen Sie Ihr erstes Projekt an", "Erstes Projekt anlegen"],
    ["/rechnungspruefung", "Noch keine Hinweise", "Zu den Projekten"],
    ["/berichte", "Noch nichts zu berichten", "Zu den Projekten"],
    ["/projects-plus", "Noch kein Projekt", "Projekt anlegen"],
    ["/projects-plus?ansicht=dokumente", "Noch keine Dokumente", "Zu den Projekten"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await expectInReach(page.locator("main").getByRole(action.startsWith("Erstes") ? "button" : "link", { name: action }));
  }
  await page.goto("/uebersicht");
  await page.getByRole("button", { name: "Erstes Projekt anlegen" }).click();
  await expect(page.getByRole("dialog", { name: "Neues Projekt" })).toContainText("Schritt 1 von 4");
});

test("Demo beenden und wieder starten", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("button", { name: "Demo beenden" }).filter({ visible: true }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "RechnungRadar findet, was auf Ihrer Rechnung fehlt" })).toBeVisible();
  await page.getByRole("button", { name: "Demo starten" }).click();
  await expect(page.getByTestId("naechster-schritt")).toBeVisible();
});

test("Aufgaben: anlegen, filtern, bearbeiten, erledigen, löschen", async ({ page }) => {
  await startDemo(page);
  await page.goto("/aufgaben");
  await expect(page.getByRole("heading", { name: "Überfällig" })).toBeVisible();

  await page.getByRole("button", { name: "Neue Aufgabe" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Aufgabe anlegen" }).click();
  await expect(dialog.getByText("Bitte eingeben, was zu tun ist.")).toBeVisible();
  await dialog.getByLabel("Was ist zu tun?").fill("Fliesenmuster abholen");
  await dialog.getByLabel("Projekt").selectOption({ label: "Büroausbau Kontor 7" });
  await dialog.getByLabel(/Zuständig/).selectOption({ label: "Jana Berger" });
  await dialog.getByRole("button", { name: "Aufgabe anlegen" }).click();
  await expect(page.getByRole("heading", { name: "Ohne Termin" })).toBeVisible();

  await page.getByRole("button", { name: /^Meine/ }).click();
  await expect(page).toHaveURL(/ansicht=meine/);
  await expect(page.getByText("Fliesenmuster abholen")).toBeVisible();
  await expect(page.getByText("Statiker anrufen")).toHaveCount(0);
  await page.getByLabel("Nach Projekt filtern").selectOption({ label: "Büroausbau Kontor 7" });
  await expect(page.getByText("Schlussrechnung vorbereiten")).toHaveCount(0);

  await page.getByRole("checkbox", { name: "Fliesenmuster abholen erledigt" }).click();
  await page.getByRole("button", { name: /^Erledigt/ }).click();
  await page.getByRole("button", { name: /^Fliesenmuster abholen/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByText("Aufgabe gelöscht")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Fliesenmuster abholen erledigt" })).toHaveCount(0);
});

test("Berichte: Zeitraum wählen und als PDF und CSV speichern", async ({ page }) => {
  await startDemo(page);
  await page.goto("/berichte");
  const figure = (label: string | RegExp) => page.locator("dl > div").filter({ hasText: label }).locator("dd");
  await expect(figure("Geprüfte Projekte")).toHaveText("6");
  await expect(figure(/Bestätigte Zusatzleistungen/)).toHaveText("4.405,00 €");
  await expect(page.getByRole("figure").getByRole("button")).toHaveCount(6);
  await page.getByRole("figure").getByRole("button").nth(0).click();
  await expect(page.locator("figcaption")).toContainText("Gefunden");

  // Lange Listen sind gekürzt und lassen sich ganz aufklappen.
  await expect(page.getByRole("link", { name: /Fluchtwegbeleuchtung nachrüsten/ })).toBeVisible();
  await page.getByRole("button", { name: "Alle 8 zeigen" }).click();
  await expect(page.getByRole("button", { name: "Alle 8 zeigen" })).toHaveCount(0);

  await page.getByRole("button", { name: "Exportieren" }).click();
  const dialog = page.getByRole("dialog", { name: "Bericht exportieren" });
  const [months] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Monatsübersicht speichern" }).click()]);
  expect(months.suggestedFilename()).toMatch(/^Monatsuebersicht-.*\.csv$/);
  const lines = (await contentOf(months)).toString("utf8").trim().split("\r\n");
  expect(lines).toHaveLength(7);
  expect(lines[0]).toContain("Bestätigt netto (EUR)");
  const [findings] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Hinweise speichern" }).click()]);
  expect((await contentOf(findings)).toString("utf8")).toContain("Fluchtwegbeleuchtung nachrüsten");
  const [pdf] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Erstellen" }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/^Bericht-.*\.pdf$/);
  expect((await contentOf(pdf)).subarray(0, 5).toString()).toBe("%PDF-");
  await dialog.getByRole("button", { name: "Schließen" }).click();

  // Ein einzelner Monat ohne Prüfung bietet einen Ausweg an. Die Demo beginnt erst fünf Monate vor heute, dieser liegt davor.
  await page.getByLabel("Zeitraum").selectOption({ index: 10 });
  await expect(page.getByText("In diesem Zeitraum wurde nichts geprüft")).toBeVisible();
  await expect(page.getByRole("button", { name: "Exportieren" })).toBeDisabled();
  await page.getByRole("button", { name: "Letzte 12 Monate zeigen" }).click();
  await expect(page.getByRole("figure").getByRole("button")).toHaveCount(12);
});

test("Projects Plus: Status, Tafel, Dokumente und Team", async ({ page }) => {
  await startDemo(page);
  await page.goto("/projects-plus");
  const status = page.getByLabel("Status von Dachgeschoss Ahornweg");
  await expect(status).toHaveValue("paused");
  await status.selectOption("active");
  await expect(page.getByText("Dachgeschoss Ahornweg: Aktiv")).toBeVisible();
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(status).toHaveValue("paused");

  await page.getByRole("tab", { name: "Tafel" }).click();
  const card = page.getByTestId("karte").filter({ hasText: "Statiker anrufen" });
  if (isPhone(page)) {
    await card.getByRole("button", { name: "Beginnen" }).click();
    await expect(card).toBeHidden();
    await page.getByRole("button", { name: /^In Arbeit/ }).click();
  } else {
    await card.dragTo(page.getByRole("region", { name: "In Arbeit" }));
    await expect(page.getByRole("region", { name: "In Arbeit" }).getByText("Statiker anrufen")).toBeVisible();
  }
  await card.getByRole("button", { name: "Erledigen" }).click();
  await expect(page.getByText("Erledigt", { exact: true }).filter({ visible: true }).first()).toBeVisible();

  await page.getByRole("tab", { name: "Dokumente" }).click();
  await expect(page.getByText("Es fehlt: Rechnung")).toBeVisible();
  await page.getByLabel("Dokument oder Projekt suchen").fill("cafe");
  await page.getByLabel("Art filtern").selectOption({ label: "Angebot" });
  await expect(page.getByRole("heading", { name: "1 Dokument", exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Angebot AN-2026-131/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Angebot_AN-2026-131.pdf");
  await page.getByRole("dialog").getByRole("button", { name: "Schließen" }).click();

  await page.getByRole("tab", { name: "Team" }).click();
  await page.getByRole("button", { name: /Tom Reuter/ }).click();
  await expect(page.getByText("Preis der Teppichfliesen klären")).toBeVisible();
});

test("Projects Plus: Termin anlegen, ändern, löschen und zurückholen", async ({ page }) => {
  await startDemo(page);
  await page.goto("/projects-plus?ansicht=termine");
  await page.getByRole("button", { name: "Neuer Termin" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Anlegen" }).click();
  await expect(dialog.getByText("Bitte eine Bezeichnung eingeben.")).toBeVisible();
  await dialog.getByLabel("Bezeichnung").fill("Übergabe Schlüssel");
  await dialog.getByLabel("Art").selectOption({ label: "Frist" });
  await dialog.getByLabel(/Uhrzeit/).fill("16:30");
  await dialog.getByRole("button", { name: "Anlegen" }).click();
  const row = page.getByRole("button", { name: /Übergabe Schlüssel/ });
  await expect(row).toContainText("16:30 Uhr");

  await page.getByRole("button", { name: "Termine", exact: true }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: "Fristen", exact: true }).click();
  await row.click();
  await dialog.getByLabel("Bezeichnung").fill("Übergabe aller Schlüssel");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  const renamed = page.getByRole("button", { name: /Übergabe aller Schlüssel/ });
  await renamed.click();
  await dialog.getByRole("button", { name: "Löschen" }).click();
  await expect(renamed).toHaveCount(0);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(renamed).toBeVisible();
});
