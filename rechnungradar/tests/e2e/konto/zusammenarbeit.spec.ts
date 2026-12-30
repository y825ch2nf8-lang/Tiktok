import { createCompany, createProject as insertProject, createUser } from "../../supabase/umgebung";
import { contentOf, createProject, expect, KITA_FILES, sample, test, uploadFiles } from "../basis";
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
  await createProject(page, "Kita Cloud");
  const url = page.url();
  const { dialog, save } = await uploadFiles(page, KITA_FILES);
  await save.click();
  await expect(dialog).toBeHidden({ timeout: 20_000 });

  await page.getByRole("tab", { name: /KI-Prüfung/ }).click();
  await page.getByRole("button", { name: "Prüfung starten" }).click();
  await expect(page.getByText(/KI-Prüfung \(OpenAI\)/)).toBeVisible({ timeout: 20_000 });
  const real = page.getByTestId("hinweis").filter({ hasText: "Von der KI gefunden" });
  await expect(real).toContainText("hohe Sicherheit");
  await real.getByRole("button").first().click();
  await expect(real.getByText("Warum ist es auffällig?")).toBeVisible();
  await expect(real.getByText("88 %")).toBeVisible();
  await real.getByRole("button", { name: "Bestätigen" }).click();
  await expect(page.getByText(/bestätigt/i).first()).toBeVisible();

  // Ein erfundenes Zitat bleibt sichtbar unsicher, egal wie überzeugt die KI ist.
  const invented = page.getByTestId("hinweis").filter({ hasText: "Von der KI erfunden" });
  if (!(await invented.getByText("Warum ist es auffällig?").isVisible())) await invented.getByRole("button").first().click();
  await expect(invented.getByText("Das Zitat steht nicht wörtlich im Dokument.")).toBeVisible();
  await expect(invented.getByText("45 %")).toBeVisible();

  // Nach dem Neuladen ist alles noch da, und das Original lässt sich laden.
  await page.goto(url);
  await page.getByRole("button", { name: /Angebot_AN-2026-126\.pdf/ }).click();
  const [original] = await Promise.all([page.waitForEvent("download"), page.getByRole("dialog").getByRole("button", { name: /Original/ }).click()]);
  expect((await contentOf(original)).subarray(0, 5).toString()).toBe("%PDF-");

  const stranger = await createUser("fritz");
  await createCompany(stranger, "Fremd AG");
  const context = await browser.newContext();
  const other = await context.newPage();
  await login(other, stranger, new URL(url).pathname);
  await expect(other.getByText("Dieses Projekt gibt es hier nicht")).toBeVisible();
  const answer = await other.request.post("/api/pruefung", { data: { projectId: url.split("/").pop() }, headers: { Origin: new URL(url).origin } });
  expect(answer.status()).toBe(404);
  await context.close();
});

test("fällt die KI aus, springt die Regelprüfung ein", async ({ page }) => {
  const owner = await createUser("rita");
  await createCompany(owner, "Rita GmbH");
  await login(page, owner);
  await createProject(page, "Ausfallprobe");
  const [offer, invoice] = sample("kita", "Angebot_AN-2026-126.pdf", "Schlussrechnung_RE-2026-211.pdf") as [string, string];
  const { dialog, save } = await uploadFiles(page, [offer, invoice]);
  await save.click();
  await expect(dialog).toBeHidden({ timeout: 20_000 });
  await page.getByRole("button", { name: /^(Dokumente hinzufügen|Hinzufügen)$/ }).first().click();
  const paste = page.getByRole("dialog");
  await paste.getByRole("button", { name: "Text einfügen" }).click();
  await paste.getByLabel("Name").fill("Ausfall-Notiz");
  await paste.getByLabel("Text").fill("Bitte bauen Sie zusätzlich eine zweite Steckdose ein. Der Aufpreis von 90,00 € ist in Ordnung.");
  await paste.getByRole("button", { name: "Text übernehmen" }).click();
  await paste.getByRole("button", { name: "1 Dokument speichern" }).click();
  await expect(paste).toBeHidden();
  await page.getByRole("tab", { name: /KI-Prüfung/ }).click();
  await page.getByRole("button", { name: "Prüfung starten" }).click();
  await expect(page.getByText(/Sie sehen das Ergebnis der eingebauten Regelprüfung\./)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("hinweis").first()).toBeVisible();
});
