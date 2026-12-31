import { extractDocument } from "@/extraction";
import { contentOf, createProject, expect, expectNoSidewaysScroll, KITA_FILES, startDemo, test, uploadFiles } from "../basis";

test("vom neuen Projekt bis zum Prüfbericht", async ({ page }) => {
  await startDemo(page);
  await createProject(page, "Umbau Testkita");

  // Hochladen: Die App erkennt die Art jedes Dokuments selbst.
  await expect(page.getByText("Laden Sie zuerst Angebot und Rechnung hoch")).toBeVisible();
  const { dialog, save } = await uploadFiles(page, KITA_FILES);
  await expect(dialog.getByLabel("Art von Angebot_AN-2026-126.pdf")).toHaveValue("offer");
  await expect(dialog.getByLabel("Art von Auftrag_Gemeinde_Wolkenburg.docx")).toHaveValue("order");
  await expect(dialog.getByLabel("Art von E-Mail_Spiegel_und_Leitung.eml")).toHaveValue("email");
  await expect(dialog.getByLabel("Art von Schlussrechnung_RE-2026-211.pdf")).toHaveValue("invoice");
  await expect(dialog.getByLabel("Art von Stundennachweis_Kita.xlsx")).toHaveValue("timesheet");
  await expectNoSidewaysScroll(page);
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("5 Dokumente gespeichert")).toBeVisible();

  // Prüfen
  await page.getByRole("button", { name: "Prüfung starten" }).click();
  await expect(page.getByRole("heading", { name: "4 Hinweise warten auf Ihre Entscheidung" })).toBeVisible();
  const rows = page.getByTestId("hinweis");
  await expect(rows).toHaveCount(4);

  // Der größte Betrag steht oben. Aufgeklappt beantwortet der Hinweis alle fünf Fragen.
  const first = rows.first();
  await first.getByRole("button").first().click();
  for (const question of ["Was wurde gefunden?", "In welchem Dokument steht es?", "Warum ist es auffällig?", "Welcher Betrag könnte betroffen sein?", "Wie sicher ist die Einschätzung?"]) {
    await expect(first.getByText(question)).toBeVisible();
  }
  await expect(first.getByText("649,00 € netto")).toBeVisible();
  await expectNoSidewaysScroll(page);

  // Die Fundstelle ist im Dokument markiert.
  await first.locator("ul button").first().click();
  await expect(page.getByRole("dialog").locator("mark")).toBeInViewport();
  await page.getByRole("dialog").getByRole("button", { name: "Schließen" }).click();

  // Bestätigen mit geändertem Betrag, danach öffnet sich der nächste Hinweis von selbst.
  await first.getByRole("button", { name: "Betrag oder Notiz anpassen" }).click();
  await first.getByLabel(/Übernommener Betrag/).fill("600,50");
  await first.getByLabel(/Notiz/).fill("Mit Frau Beispiel abgestimmt");
  await first.getByRole("button", { name: "Bestätigen" }).click();
  await expect(page.getByRole("heading", { name: "3 Hinweise warten auf Ihre Entscheidung" })).toBeVisible();
  await expect(first.getByText("512,00 € netto")).toBeVisible();
  await first.getByRole("button", { name: "Ablehnen" }).click();
  await expect(page.getByRole("heading", { name: "2 Hinweise warten auf Ihre Entscheidung" })).toBeVisible();
  await expect(first.getByText("272,00 € netto")).toBeVisible();
  await first.getByRole("button", { name: "Unklar" }).click();
  await expect(page.getByRole("heading", { name: "1 Hinweis wartet auf Ihre Entscheidung" })).toBeVisible();

  // Zurücknehmen geht auch.
  await page.getByRole("button", { name: "Rückgängig" }).last().click();
  await expect(page.getByRole("heading", { name: "2 Hinweise warten auf Ihre Entscheidung" })).toBeVisible();

  // Alles bleibt nach dem Neuladen erhalten.
  await page.reload();
  await expect(page.getByRole("heading", { name: "2 Hinweise warten auf Ihre Entscheidung" })).toBeVisible();

  // Rechnungsprüfung rechnet vor, was sich ändern würde.
  await page.getByRole("tab", { name: "Rechnungsprüfung" }).click();
  await expect(page.getByText("Neue Nettosumme")).toBeVisible();
  await expect(page.getByRole("term").filter({ hasText: "Bestätigte Zusatzleistungen" }).locator("..")).toContainText("600,50 €");
  await expectNoSidewaysScroll(page);

  // Export
  await page.getByRole("button", { name: "Exportieren" }).click();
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

test("Entscheidungen in der Rechnungsprüfung über alle Projekte", async ({ page }) => {
  await startDemo(page);
  await page.goto("/rechnungspruefung");
  await expect(page.getByRole("button", { name: /^Zu entscheiden 11$/ })).toBeVisible();
  await page.getByRole("button", { name: /Strahlenschutz-Auskleidung/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Hinweis 1 von 11");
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
