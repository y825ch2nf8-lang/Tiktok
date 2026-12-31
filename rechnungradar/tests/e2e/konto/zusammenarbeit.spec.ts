import { createCompany, createProject as insertProject, createUser } from "../../supabase/umgebung";
import { contentOf, createProject, currentStep, expect, expectInReach, goToStep, KITA_FILES, sample, test, uploadFiles } from "../basis";
import { login, mailLink, newEmail, PASSWORD } from "./hilfen";

test("eine Kollegin einladen, die noch kein Konto hat", async ({ page, browser }) => {
  const owner = await createUser("ina");
  const company = await createCompany(owner, "Einladung GmbH");
  await insertProject(owner, company, "Gemeinsames Projekt");
  await login(page, owner, "/einstellungen?bereich=team");
  await page.getByRole("button", { name: "Einladen" }).click();
  const email = newEmail("gast");
  await page.getByRole("dialog").getByLabel(/E-Mail-Adresse/).fill(email);
  await page.getByRole("button", { name: "Link erstellen" }).click();
  const link = await page.getByRole("textbox", { name: "Einladungslink" }).inputValue();

  const context = await browser.newContext();
  const guest = await context.newPage();
  await guest.goto(link);
  await expect(guest.getByText("Sie wurden eingeladen.")).toBeVisible();
  await guest.getByRole("link", { name: "Konto anlegen" }).click();
  await guest.getByLabel("Ihr Name").fill("Greta Gast");
  await guest.getByLabel("E-Mail-Adresse").fill(email);
  await guest.getByLabel("Passwort", { exact: true }).fill(PASSWORD);
  await guest.getByRole("button", { name: "Konto anlegen" }).click();
  await guest.goto(await mailLink(email, "bestätigen"));
  await guest.getByRole("button", { name: "E-Mail-Adresse bestätigen" }).click();
  // Die Einladung ist nach der Bestätigung nicht vergessen.
  await expect(guest.getByRole("heading", { name: "Einladung von Einladung GmbH" })).toBeVisible();
  await expect(guest.getByText("Ihre Rolle: Mitarbeit.")).toBeVisible();
  await guest.getByRole("button", { name: /annehmen/ }).click();
  await expect(guest).toHaveURL(/\/uebersicht$/);
  await guest.goto("/projekte");
  await expect(guest.getByRole("link", { name: /Gemeinsames Projekt/ })).toBeVisible();

  // Mitarbeitende sehen das Team, dürfen es aber nicht verwalten.
  await guest.goto("/einstellungen?bereich=team");
  await expect(guest.getByText("Greta Gast").filter({ visible: true }).first()).toBeVisible();
  await expect(guest.getByRole("button", { name: "Einladen" })).toHaveCount(0);
  await guest.goto(link);
  await expect(guest.getByText("Diese Einladung funktioniert nicht")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Rolle von Greta Gast")).toHaveValue("member");
  await context.close();
});

test("Dokumente hochladen, mit KI prüfen, entscheiden, und niemand sonst sieht etwas", async ({ page, browser }) => {
  const owner = await createUser("olga");
  await createCompany(owner, "Olga Bau GmbH");
  await login(page, owner);
  // Ein neues Unternehmen beginnt mit einer Einladung zum ersten Projekt, nicht mit leeren Karten.
  await expect(page.getByRole("heading", { name: "In vier Schritten zum Ergebnis" })).toBeVisible();
  await expectInReach(page.getByRole("button", { name: "Erstes Projekt anlegen" }));
  await createProject(page, "Kita Cloud");
  const path = new URL(page.url()).pathname;
  const { dialog, save } = await uploadFiles(page, KITA_FILES);
  await save.click();
  await expect(dialog).toBeHidden({ timeout: 20_000 });

  await page.getByRole("button", { name: "Weiter zur KI-Prüfung" }).click();
  await expect(page.getByText("Mit KI-Dienst")).toBeVisible();
  await page.getByRole("button", { name: "KI-Prüfung starten" }).click();
  await expect(page.getByRole("heading", { name: /\d Hinweise gefunden$/ })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("KI-Prüfung (OpenAI)")).toBeVisible();
  await page.getByRole("button", { name: "Hinweise prüfen" }).click();

  // Ein erfundenes Zitat bleibt sichtbar unsicher, egal wie überzeugt die KI ist.
  const list = page.getByRole("complementary", { name: "Alle Hinweise dieses Projekts" });
  await list.getByRole("button", { name: /^Alle \d Hinweise$/ }).click();
  await list.getByRole("button", { name: /Von der KI erfunden/ }).click();
  await expect(page.getByRole("heading", { name: "Von der KI erfunden" })).toBeVisible();
  await expect(page.getByText("Dieses Zitat steht nicht wörtlich im Dokument.", { exact: false })).toBeVisible();
  await expect(page.getByText("45 %")).toBeVisible();

  await list.getByRole("button", { name: /Von der KI gefunden/ }).click();
  await expect(page.getByRole("heading", { name: /Von der KI gefunden/ })).toBeVisible();
  await expect(page.getByText("88 %, hohe Sicherheit")).toBeVisible();
  await expect(page.getByText("Dieses Zitat steht nicht wörtlich im Dokument.", { exact: false })).toBeHidden();
  await page.getByRole("button", { name: "Bestätigen", exact: true }).click();
  await expect(page.getByText(/^1 von \d entschieden$/)).toBeVisible();

  // Nach dem Neuladen ist alles noch da, und das Original lässt sich laden.
  await page.goto(path);
  await expect(currentStep(page)).toContainText("Hinweise");
  await expect(page.getByText(/^1 von \d entschieden$/)).toBeVisible();
  await goToStep(page, "Dokumente");
  await page.getByRole("button", { name: /Angebot AN-2026-126/ }).click();
  const [original] = await Promise.all([page.waitForEvent("download"), page.getByRole("dialog").getByRole("button", { name: "Original herunterladen" }).click()]);
  expect((await contentOf(original)).subarray(0, 5).toString()).toBe("%PDF-");

  const stranger = await createUser("fritz");
  await createCompany(stranger, "Fremd AG");
  const context = await browser.newContext();
  const other = await context.newPage();
  await login(other, stranger, path);
  await expect(other.getByText("Dieses Projekt gibt es hier nicht")).toBeVisible();
  const answer = await other.request.post("/api/pruefung", { data: { projectId: path.split("/").pop() }, headers: { Origin: new URL(page.url()).origin } });
  expect(answer.status()).toBe(404);
  await context.close();
});

test("fällt die KI aus, springt die Regelprüfung ein", async ({ page }) => {
  const owner = await createUser("rita");
  await createCompany(owner, "Rita GmbH");
  await login(page, owner);
  await createProject(page, "Ausfallprobe");
  const { dialog, save } = await uploadFiles(page, sample("kita", "Angebot_AN-2026-126.pdf", "Schlussrechnung_RE-2026-211.pdf"));
  await save.click();
  await expect(dialog).toBeHidden({ timeout: 20_000 });
  await page.getByRole("button", { name: "Text einfügen" }).click();
  await dialog.getByLabel("Name").fill("Ausfall-Notiz");
  await dialog.getByLabel("Text").fill("Bitte bauen Sie zusätzlich eine zweite Steckdose ein. Der Aufpreis von 90,00 € ist in Ordnung.");
  await dialog.getByRole("button", { name: "Text übernehmen" }).click();
  await dialog.getByRole("button", { name: "1 Dokument speichern" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Weiter zur KI-Prüfung" }).click();
  await page.getByRole("button", { name: "KI-Prüfung starten" }).click();
  await expect(page.getByText(/Sie sehen das Ergebnis der eingebauten Regelprüfung\./)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: /Hinweise? gefunden$/ })).toBeVisible();
  await expect(page.getByText(/^Geprüft am .* von: Regelprüfung$/)).toBeVisible();
});
