import { expect, type Page } from "@playwright/test";
import { localKeys } from "../../lokale-supabase";

export const PASSWORD = "Ein-gutes-Testpasswort";

let counter = 0;
export const newEmail = (name: string) => `${name}-${Date.now()}-${process.pid}-${(counter += 1)}@example.com`;

interface MailList {
  messages: Array<{ ID: string; Subject: string }>;
}

/** Wartet auf die neueste E-Mail mit diesem Betreff und gibt den Link daraus zurück. */
export async function mailLink(email: string, subject: string): Promise<string> {
  const { MAILPIT_URL } = localKeys();
  let id: string | undefined;
  await expect
    .poll(async () => {
      const response = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${email}" subject:"${subject}"`)}`);
      id = ((await response.json()) as MailList).messages[0]?.ID;
      return id !== undefined;
    }, { message: `E-Mail „${subject}“ an ${email}`, timeout: 10_000 })
    .toBe(true);
  const message = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${id}`)).json()) as { HTML: string };
  const link = /href="([^"]+)"/.exec(message.HTML)?.[1]?.replace(/&amp;/g, "&");
  if (!link) throw new Error("In der E-Mail steht kein Link");
  return link;
}

export async function fillLogin(page: Page, email: string, password: string) {
  await page.getByLabel("E-Mail-Adresse").fill(email);
  await page.getByLabel("Passwort", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Anmelden" }).click();
}

export async function login(page: Page, user: { email: string; password: string }, path = "/uebersicht") {
  await page.goto(path === "/uebersicht" ? "/login" : `/login?weiter=${encodeURIComponent(path)}`);
  await fillLogin(page, user.email, user.password);
  await expect(page).toHaveURL((url) => !url.pathname.startsWith("/login"));
}

export async function logout(page: Page) {
  await page.getByRole("button", { name: "Mehr" }).click();
  await page.getByRole("dialog", { name: "Mehr" }).getByRole("button", { name: "Abmelden" }).click();
  await expect(page).toHaveURL(/\/login$/);
}
