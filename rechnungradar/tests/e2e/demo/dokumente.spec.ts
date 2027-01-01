import { createProject, expect, sample, startDemo, test, uploadFiles } from "../basis";

test("erklärt, warum eine Datei nicht geht", async ({ page }) => {
  await startDemo(page);
  await createProject(page, "Dateitest");
  await page.getByTestId("dateien").setInputFiles([
    { name: "alt.doc", mimeType: "application/msword", buffer: Buffer.from("D0CF11E0", "hex") },
    { name: "leer.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(0) },
    { name: "getarnt.pdf", mimeType: "application/pdf", buffer: Buffer.from("MZ das ist ein Programm") },
  ]);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("alert")).toHaveCount(3);
  await expect(dialog.getByText(/\.docx/).last()).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Speichern" })).toBeDisabled();
});

test("beim Speichern bleibt die Liste ruhig stehen, bis das Fenster zu ist", async ({ page }) => {
  await startDemo(page);
  await createProject(page, "Ruhetest");
  const { dialog, save } = await uploadFiles(page, sample("kita", "Angebot_AN-2026-126.pdf", "Auftrag_Gemeinde_Wolkenburg.docx", "Stundennachweis_Kita.xlsx"));
  // Ein Springen dauert nur Sekundenbruchteile. Deshalb schreibt die Seite jede Änderung selbst mit.
  const before = await dialog.getByRole("list").evaluate((list) => {
    const heights: number[] = [];
    Object.assign(window, { heights });
    const frame = list.closest("[role=dialog]") as HTMLElement;
    new MutationObserver(() => {
      if (frame.isConnected) heights.push(frame.querySelector("ul")?.offsetHeight ?? 0);
    }).observe(frame, { attributes: true, characterData: true, childList: true, subtree: true });
    return (list as HTMLElement).offsetHeight;
  });
  await save.click();
  await expect(dialog).toBeHidden();
  const heights = await page.evaluate(() => (window as unknown as { heights: number[] }).heights);
  expect(heights.length).toBeGreaterThan(0);
  expect([...new Set(heights)]).toEqual([before]);
});

test("Text einfügen, bearbeiten, Art ändern, Original laden, löschen", async ({ page }) => {
  await startDemo(page);
  await createProject(page, "Texttest");

  // Eine E-Mail einfach hineinkopieren
  await page.getByRole("button", { name: "Text einfügen" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Text übernehmen" }).click();
  await expect(dialog.getByText("Bitte den Text einfügen.")).toBeVisible();
  await dialog.getByLabel("Name").fill("E-Mail vom 02.10.");
  await dialog.getByLabel("Text").fill("Von: Eva Beispiel\nAn: Berger Projektbau\nBetreff: Steckdosen\n\nBitte setzen Sie noch 2 weitere Steckdosen im Flur.");
  await dialog.getByRole("button", { name: "Text übernehmen" }).click();
  await expect(dialog.getByLabel("Art von E-Mail vom 02.10.")).toHaveValue("email");
  await dialog.getByRole("button", { name: "1 Dokument speichern" }).click();
  await expect(dialog).toBeHidden();

  const { save } = await uploadFiles(page, sample("kita", "Angebot_AN-2026-126.pdf"));
  await save.click();
  await expect(dialog).toBeHidden();

  // Original herunterladen: Es ist unverändert.
  const offer = page.getByRole("button", { name: /Angebot AN-2026-126/ });
  await expect(offer).toContainText("12.454,00 € netto, 6 Positionen");
  await offer.click();
  const [original] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Original herunterladen" }).click()]);
  expect(original.suggestedFilename()).toBe("Angebot_AN-2026-126.pdf");

  // Text korrigieren: Die Eckdaten rechnen sich neu.
  await dialog.getByText("Wurde etwas falsch erkannt?").click();
  await dialog.getByRole("button", { name: "Text bearbeiten" }).click();
  await dialog.getByLabel("Ausgelesener Text").fill("Angebot AN-2026-126\nPos.  Bezeichnung  Menge  Einheit  Einzelpreis  Gesamt\n1  Regal montieren  2  Stk  50,00 €  100,00 €\nNettobetrag  100,00 €");
  await dialog.getByRole("button", { name: "Text speichern" }).click();
  await expect(page.getByText("Text gespeichert. Bitte danach erneut prüfen.")).toBeVisible();
  await dialog.getByText("Wurde etwas falsch erkannt?").click();
  await dialog.getByLabel("Art des Dokuments").selectOption("order");
  await expect(page.getByText("Art geändert. Bitte danach erneut prüfen.")).toBeVisible();
  await dialog.getByRole("button", { name: "Schließen" }).click();
  const order = page.getByRole("button", { name: /Auftrag AN-2026-126/ });
  await expect(order).toContainText("100,00 € netto, 1 Position");

  await order.click();
  await dialog.getByRole("button", { name: "Dokument löschen" }).click();
  await expect(page.getByRole("dialog", { name: "Dokument löschen?" })).toBeVisible();
  await page.getByRole("button", { name: "Dokument löschen" }).click();
  await expect(page.getByText("Dokument gelöscht")).toBeVisible();
  await expect(order).toHaveCount(0);
  await expect(page.getByRole("button", { name: /E-Mail vom 02\.10\./ })).toBeVisible();
});
