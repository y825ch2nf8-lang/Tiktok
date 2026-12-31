import { extractDocument } from "@/extraction";
import { contentOf, createProject, currentStep, expect, expectInReach, expectNoSidewaysScroll, goToStep, KITA_FILES, startDemo, test, uploadFiles } from "../basis";

test("in vier Schritten vom neuen Projekt zum Prüfbericht", async ({ page }) => {
  await startDemo(page);
  await createProject(page, "Umbau Testkita");

  // Schritt 2: Die App erkennt die Art jedes Dokuments selbst.
  await expect(page.getByRole("heading", { name: "Dokumente hinzufügen" })).toBeVisible();
  const { dialog, save } = await uploadFiles(page, KITA_FILES);
  await expect(dialog.getByLabel("Art von Angebot_AN-2026-126.pdf")).toHaveValue("offer");
  await expect(dialog.getByLabel("Art von Auftrag_Gemeinde_Wolkenburg.docx")).toHaveValue("order");
  await expect(dialog.getByLabel("Art von E-Mail_Spiegel_und_Leitung.eml")).toHaveValue("email");
  await expect(dialog.getByLabel("Art von Schlussrechnung_RE-2026-211.pdf")).toHaveValue("invoice");
  await expect(dialog.getByLabel("Art von Stundennachweis_Kita.xlsx")).toHaveValue("timesheet");
  await expectNoSidewaysScroll(page);
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("heading", { name: "Die Dokumente sind da" })).toBeVisible();
  await expect(page.getByText("5 Dokumente liegen bereit.")).toBeVisible();
  // Keine Meldung darf auf dem Knopf für die nächste Aktion liegen.
  await expectInReach(page.getByRole("button", { name: "Weiter zur KI-Prüfung" }));
  await page.getByRole("button", { name: "Weiter zur KI-Prüfung" }).click();

  // Schritt 3: Die Demo sagt offen, dass kein KI-Dienst verbunden ist.
  await expect(currentStep(page)).toContainText("KI-Prüfung");
  await expect(page.getByText("Demo ohne KI-Dienst")).toBeVisible();
  await page.getByRole("button", { name: "KI-Prüfung starten" }).click();
  await expectInReach(page.getByRole("heading", { name: "Ihre Dokumente werden verglichen" }));
  await expect(page.getByTestId("gefunden")).toHaveText("1.433,00\u00a0€");
  // Das Ergebnis steht oben im Bild, nicht irgendwo über dem Rand.
  await expectInReach(page.getByRole("heading", { name: "4 Hinweise gefunden" }));
  await expectInReach(page.getByTestId("gefunden"));
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "Hinweise prüfen" }).click();

  // Schritt 4: Der größte Betrag kommt zuerst. Jeder Hinweis beantwortet alle fünf Fragen.
  const finding = (position: number) => page.getByRole("heading", { name: `Hinweis ${position} von 4` });
  await expect(currentStep(page)).toContainText("Hinweise");
  await expect(finding(1)).toBeVisible();
  for (const question of ["Was wurde gefunden?", "In welchem Dokument steht es?", "Warum ist es auffällig?", "Welcher Betrag könnte betroffen sein?", "Wie sicher ist die Einschätzung?"]) {
    await expect(page.getByText(question)).toBeVisible();
  }
  await expect(page.getByText("649,00 € netto")).toBeVisible();
  await expectNoSidewaysScroll(page);
  // Entscheiden geht, ohne zu scrollen.
  for (const choice of ["Bestätigen", "Ablehnen", "Unklar"]) await expectInReach(page.getByRole("button", { name: choice, exact: true }));

  // Die Fundstelle ist im Dokument markiert.
  await page.locator("dl ul button").first().click();
  await expect(page.getByRole("dialog").locator("mark")).toBeInViewport();
  await page.getByRole("dialog").getByRole("button", { name: "Schließen" }).click();

  // Bestätigen mit geändertem Betrag, danach kommt der nächste Hinweis von selbst.
  await page.getByRole("button", { name: "Betrag oder Notiz anpassen" }).click();
  await page.getByLabel(/Übernommener Betrag/).fill("600,50");
  await page.getByLabel(/Notiz/).fill("Mit Frau Beispiel abgestimmt");
  await page.getByRole("button", { name: "Bestätigen" }).click();
  await expect(finding(2)).toBeVisible();
  await expect(page.getByText("1 von 4 entschieden")).toBeVisible();
  await expect(page.getByText("512,00 € netto")).toBeVisible();
  await page.getByRole("button", { name: "Ablehnen" }).click();
  await expect(finding(3)).toBeVisible();
  await expect(page.getByText("272,00 € netto")).toBeVisible();
  await page.getByRole("button", { name: "Unklar" }).click();
  await expect(finding(4)).toBeVisible();
  await expect(page.getByText("3 von 4 entschieden")).toBeVisible();

  // Zurücknehmen geht auch, und nach dem Neuladen ist alles noch da.
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(page.getByText("2 von 4 entschieden")).toBeVisible();
  await page.reload();
  await expect(page.getByText("2 von 4 entschieden")).toBeVisible();
  await expect(finding(4)).toBeVisible();
  await page.getByRole("button", { name: "Ablehnen" }).click();
  await expect(finding(3)).toBeVisible();
  await page.getByRole("button", { name: "Unklar" }).click();

  // Das Ergebnis rechnet vor, was sich auf der Rechnung ändern würde.
  await expect(page.getByRole("heading", { name: "Fertig geprüft" })).toBeVisible();
  await expect(page.getByText("1 bestätigt, 2 abgelehnt und 1 unklar")).toBeVisible();
  await expect(page.getByTestId("bestaetigt")).toHaveText("600,50\u00a0€");
  await expect(page.getByRole("term").filter({ hasText: "Neue Nettosumme" }).locator("..")).toContainText("12.270,50 €");
  await expect(page.getByText("Ein Hinweis ist noch unklar")).toBeVisible();
  await expectNoSidewaysScroll(page);

  // Export
  await page.getByRole("button", { name: "Ergebnis exportieren" }).click();
  await expect(page.getByText("Es wird nichts verschickt")).toBeVisible();
  const [csv] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Speichern" }).click()]);
  expect(csv.suggestedFilename()).toMatch(/^Bestaetigte-Hinweise-Umbau-Testkita-\d{4}-\d{2}-\d{2}\.csv$/);
  const table = (await contentOf(csv)).toString("utf8");
  expect(table.startsWith("\uFEFF")).toBe(true);
  expect(table.trim().split("\r\n")).toHaveLength(2);
  expect(table).toContain("600,50");
  expect(table).toContain("Mit Frau Beispiel abgestimmt");

  const [pdf] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), page.getByRole("button", { name: "Erstellen" }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/^Pruefbericht-Umbau-Testkita-.*\.pdf$/);
  const report = await extractDocument({ name: "bericht.pdf", data: new Uint8Array(await contentOf(pdf)) });
  expect(report.text).toContain("Umbau Testkita");
  expect(report.text).toContain("600,50");
  expect(report.text).toContain("Mit Frau Beispiel abgestimmt");
  expect(report.text).toMatch(/ersetzt keine Rechts- oder Steuerberatung/);
});

test("die Startseite führt genau zur nächsten Aufgabe", async ({ page }) => {
  await startDemo(page);
  const next = page.getByTestId("naechster-schritt");
  await expect(next.getByRole("heading", { name: "Als Nächstes: 7 Hinweise prüfen" })).toBeVisible();
  await expect(next.getByRole("link", { name: "Praxisumbau Albers" })).toBeVisible();
  await expect(page.getByTestId("potenzial")).toHaveText("7.183\u00a0€");
  // Der Knopf für die nächste Aktion ist ohne Scrollen zu sehen.
  await expectInReach(next.getByRole("link", { name: "Hinweise prüfen" }));
  await next.getByRole("link", { name: "Hinweise prüfen" }).click();
  // Worum es geht, um wie viel, und die Entscheidung: alles ohne Scrollen zu sehen.
  await expectInReach(page.getByRole("heading", { name: /^Strahlenschutz-Auskleidung/ }));
  await expectInReach(page.getByRole("button", { name: "Bestätigen", exact: true }));
  await expect(page.getByRole("heading", { level: 1, name: "Praxisumbau Albers" })).toBeVisible();
  await expect(currentStep(page)).toContainText("Hinweise");

  // Blättern, ohne zu entscheiden
  await expect(page.getByRole("heading", { name: "Hinweis 1 von 7" })).toBeVisible();
  await page.getByRole("button", { name: "Nächster Hinweis" }).click();
  await expect(page.getByRole("heading", { name: "Hinweis 2 von 7" })).toBeVisible();
  await page.getByRole("button", { name: "Vorheriger Hinweis" }).click();
  await expect(page.getByRole("heading", { name: "Hinweis 1 von 7" })).toBeVisible();

  // Jeder Schritt lässt sich antippen und bietet genau eine nächste Aktion an.
  for (const [step, heading, action] of [
    ["Projekt", "Angaben zum Projekt", "Weiter zu den Dokumenten"],
    ["Dokumente", "Die Dokumente sind da", "Weiter zur KI-Prüfung"],
    ["KI-Prüfung", "7 Hinweise gefunden", "Hinweise prüfen"],
  ] as const) {
    await goToStep(page, step);
    await expect(currentStep(page)).toContainText(step);
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await expectInReach(page.getByRole("button", { name: action }));
  }
});

test("ohne eigene Dateien mit den Beispieldokumenten ausprobieren", async ({ page }) => {
  await startDemo(page);
  await createProject(page, "Probelauf");
  await page.getByRole("button", { name: "Beispieldokumente nehmen" }).click();
  const dialog = page.getByRole("dialog", { name: "Dokumente hinzufügen" });
  await dialog.getByRole("button", { name: "5 Dokumente speichern" }).click({ timeout: 20_000 });
  await expect(dialog).toBeHidden();
  await expect(page.getByText("5 Dokumente liegen bereit.")).toBeVisible();

  // Wer mitten im Ablauf aussteigt, landet beim nächsten Öffnen beim richtigen Schritt.
  await page.goto("/projekte");
  await expect(page.getByRole("link", { name: /Probelauf/ })).toContainText("Bereit zur KI-Prüfung");
  await page.getByRole("link", { name: /Probelauf/ }).click();
  await expect(currentStep(page)).toContainText("KI-Prüfung");
  await expectInReach(page.getByRole("button", { name: "KI-Prüfung starten" }));
});

test("fehlt ein Dokument, sagt jeder Schritt, welches", async ({ page }) => {
  await startDemo(page);
  await page.goto("/projekte/demo-cafe?schritt=dokumente");
  await expect(page.getByRole("button", { name: "Rechnung hinzufügen" }).first()).toBeVisible();

  await createProject(page, "Nur Angebot");
  const { dialog, save } = await uploadFiles(page, [KITA_FILES[0] as string]);
  await save.click();
  await expect(dialog).toBeHidden();
  await goToStep(page, "KI-Prüfung");
  await expect(page.getByRole("heading", { name: "Für die Prüfung fehlt noch etwas" })).toBeVisible();
  await goToStep(page, "Hinweise");
  await expect(page.getByText("Zuerst braucht die Prüfung Ihre Dokumente.")).toBeVisible();
  await page.getByRole("button", { name: "Dokumente hinzufügen" }).click();
  await expect(currentStep(page)).toContainText("Dokumente");

  // Der Knopf in der Leiste öffnet gleich das Fenster für das fehlende Dokument.
  await page.getByRole("button", { name: "Rechnung hinzufügen" }).last().click();
  await expect(page.getByRole("dialog", { name: "Rechnung hinzufügen" })).toBeVisible();
  await page.getByTestId("weitere-dateien").setInputFiles(KITA_FILES[3] as string);
  await page.getByRole("button", { name: "1 Dokument speichern" }).click({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Weiter zur KI-Prüfung" })).toBeVisible();
});

test("Hinweise aller Projekte der Reihe nach entscheiden", async ({ page }) => {
  await startDemo(page);
  await page.goto("/rechnungspruefung");
  await expect(page.getByRole("button", { name: /^Zu entscheiden 11$/ })).toBeVisible();
  await expect(page.getByTestId("summe")).toHaveText("7.183,00\u00a0€");
  await page.getByRole("button", { name: "Der Reihe nach prüfen" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Hinweis 1 von 11");
  await expect(dialog.getByRole("heading").first()).toContainText("Strahlenschutz-Auskleidung");
  await dialog.getByRole("button", { name: "Bestätigen" }).click();
  await expect(dialog).toContainText("Hinweis 1 von 10");
  await expect(dialog.getByRole("heading").first()).toContainText("Schallschutztüren");
  await expect(dialog.getByText("Was wurde gefunden?")).toBeInViewport();
  await dialog.getByRole("button", { name: "Schließen" }).click();
  await expect(page.getByRole("button", { name: /^Zu entscheiden 10$/ })).toBeVisible();

  // Nur ein Projekt ansehen, eine Entscheidung nachträglich ändern.
  await page.getByLabel("Projekt auswählen").selectOption({ label: "Praxisumbau Albers" });
  await expect(page).toHaveURL(/projekt=demo-albers/);
  await page.getByRole("button", { name: /^Bestätigt 1$/ }).click();
  await page.getByRole("button", { name: /Strahlenschutz-Auskleidung/ }).click();
  await dialog.getByRole("button", { name: "Entscheidung ändern" }).click();
  await dialog.getByRole("button", { name: "Ablehnen" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: /^Abgelehnt 1$/ })).toBeVisible();
});
