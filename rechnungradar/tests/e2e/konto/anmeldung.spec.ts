import { createCompany, createUser } from "../../supabase/umgebung";
import { expect, test } from "../basis";
import { fillLogin, login, logout, mailLink, newEmail, PASSWORD } from "./hilfen";

test("registrieren, E-Mail bestätigen, Unternehmen anlegen, ab- und anmelden", async ({ page }) => {
  // Geschützte Seiten führen zur Anmeldung und danach zurück.
  await page.goto("/berichte?zeitraum=12");
  await expect(page).toHaveURL(/\/login\?weiter=%2Fberichte%3Fzeitraum%3D12$/);
  await page.getByRole("link", { name: "Konto anlegen" }).click();

  const email = newEmail("neu");
  await page.getByRole("button", { name: "Konto anlegen" }).click();
  await expect(page.getByText("Bitte Ihren Namen eingeben.")).toBeVisible();
  await page.getByLabel("Ihr Name").fill("Nora Neu");
  await page.getByLabel("E-Mail-Adresse").fill(email);
  await page.getByLabel("Passwort", { exact: true }).fill("kurz");
  await page.getByRole("button", { name: "Konto anlegen" }).click();
  await expect(page.getByText("Bitte mindestens 10 Zeichen verwenden.")).toBeVisible();
  await page.getByLabel("Passwort", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Konto anlegen" }).click();
  await expect(page.getByRole("heading", { name: "Bitte E-Mail bestätigen" })).toBeVisible();
  await mailLink(email, "bestätigen");

  // Vor der Bestätigung kommt niemand hinein, aber es gibt einen Weg weiter.
  const early = await page.context().newPage();
  await early.goto("/login");
  await fillLogin(early, email, PASSWORD);
  await expect(early.getByText("Bitte bestätigen Sie zuerst Ihre E-Mail-Adresse.")).toBeVisible();
  await early.waitForTimeout(1_100); // Der Mailserver erlaubt lokal eine E-Mail pro Sekunde.
  await early.getByRole("button", { name: "E-Mail erneut senden" }).click();
  await expect(early.getByText("E-Mail erneut verschickt")).toBeVisible();
  await early.close();

  await page.goto(await mailLink(email, "bestätigen"));
  await page.getByRole("button", { name: "E-Mail-Adresse bestätigen" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Name des Unternehmens").fill("Neu & Söhne GmbH");
  await page.getByRole("button", { name: "Unternehmen anlegen" }).click();
  await expect(page).toHaveURL(/\/uebersicht$/);
  await expect(page.getByRole("button", { name: /Neu & Söhne GmbH/ })).toBeVisible();

  await logout(page);
  await page.goto("/projekte");
  await expect(page).toHaveURL(/\/login\?weiter=%2Fprojekte$/);
  await fillLogin(page, email, PASSWORD);
  await expect(page).toHaveURL(/\/projekte$/);
});

test("Passwort vergessen und später in den Einstellungen ändern", async ({ page, konsole }) => {
  const user = await createUser("pia");
  await createCompany(user, "Pia GmbH");
  await page.goto("/login");
  await fillLogin(page, user.email, "falsches-passwort");
  await expect(page.getByText("E-Mail-Adresse oder Passwort stimmt nicht.")).toBeVisible();
  await page.getByRole("link", { name: "Passwort vergessen?" }).click();
  await expect(page.getByRole("heading", { name: "Passwort vergessen" })).toBeVisible();
  // Die Adresse von der Anmeldung steht schon da.
  await expect(page.getByLabel("E-Mail-Adresse")).toHaveValue(user.email);
  await page.getByRole("button", { name: "Link anfordern" }).click();
  await expect(page.getByText("E-Mail unterwegs")).toBeVisible();

  const link = await mailLink(user.email, "Neues Passwort");
  await page.goto(link);
  await page.getByRole("button", { name: "Weiter zum neuen Passwort" }).click();
  await page.getByLabel("Neues Passwort").fill("Mein-neues-Passwort-1");
  await page.getByRole("button", { name: "Passwort speichern" }).click();
  await expect(page).toHaveURL(/\/uebersicht$/);

  await page.goto("/einstellungen");
  await page.getByRole("button", { name: "Passwort ändern" }).click();
  const dialog = page.getByRole("dialog", { name: "Passwort ändern" });
  await dialog.getByLabel("Bisheriges Passwort").fill("stimmt-nicht-ganz");
  await dialog.getByLabel("Neues Passwort").fill("Mein-neues-Passwort-2");
  await dialog.getByRole("button", { name: "Passwort ändern" }).click();
  await expect(dialog.getByText("Das bisherige Passwort stimmt nicht.")).toBeVisible();
  await dialog.getByLabel("Bisheriges Passwort").fill("Mein-neues-Passwort-1");
  await dialog.getByRole("button", { name: "Passwort ändern" }).click();
  await expect(page.getByText("Passwort geändert")).toBeVisible();

  await logout(page);
  await login(page, { email: user.email, password: "Mein-neues-Passwort-2" });
  await expect(page).toHaveURL(/\/uebersicht$/);

  // Der Link aus der E-Mail funktioniert nur einmal.
  await page.goto(link);
  await page.getByRole("button", { name: "Weiter zum neuen Passwort" }).click();
  await expect(page.getByText("Der Link funktioniert nicht")).toBeVisible();

  // Abgelehnte Anmeldungen meldet der Browser von selbst in der Konsole. Andere Fehler darf es nicht geben.
  expect(konsole.filter((message) => !/status of 40[03]/.test(message))).toEqual([]);
  konsole.length = 0;
});

test("Konto löschen, nachdem das letzte Unternehmen gelöscht ist", async ({ page, konsole }) => {
  const user = await createUser("kai");
  await createCompany(user, "Kai GmbH");
  await login(page, user, "/einstellungen?bereich=daten");
  await expect(page.getByText(/sobald Sie zu keinem Unternehmen mehr gehören/)).toBeVisible();
  await page.getByRole("button", { name: "Unternehmen löschen" }).click();
  await page.getByLabel(/Zur Sicherheit eintippen/).fill("Kai GmbH");
  await page.getByRole("button", { name: "Endgültig löschen" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByRole("button", { name: "Konto löschen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Konto löschen" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await fillLogin(page, user.email, user.password);
  await expect(page.getByText("E-Mail-Adresse oder Passwort stimmt nicht.")).toBeVisible();
  expect(konsole.filter((message) => !/status of 40[03]/.test(message))).toEqual([]);
  konsole.length = 0;
});
