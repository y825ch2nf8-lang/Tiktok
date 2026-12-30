import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { localKeys } from "../lokale-supabase";

export { localKeys };

const options = { auth: { persistSession: false, autoRefreshToken: false } };

export const anonymous = () => createClient(localKeys().API_URL, localKeys().PUBLISHABLE_KEY, options);
let connection: postgres.Sql | null = null;
/** Direkter Datenbankzugang zum Vorbereiten und Nachsehen. Die App selbst hat so etwas nicht. */
export const sql = (): postgres.Sql => (connection ??= postgres(localKeys().DB_URL, { max: 1, onnotice: () => undefined }));

/** Nur zum Anlegen von Testkonten. Auf Tabellen hat dieser Schlüssel absichtlich keinen Zugriff. */
export const admin = () => createClient(localKeys().API_URL, localKeys().SECRET_KEY, options);

export interface TestUser {
  id: string;
  email: string;
  password: string;
  client: SupabaseClient;
}

let counter = 0;

export async function createUser(name: string): Promise<TestUser> {
  counter += 1;
  const email = `${name.toLowerCase()}-${Date.now()}-${process.pid}-${counter}@example.com`;
  const password = "Test-Passwort-2026";
  const { data, error } = await admin().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: name },
  });
  if (error || !data.user) throw error ?? new Error("Testnutzer fehlt");
  const client = anonymous();
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return { id: data.user.id, email, password, client };
}

/** Holt das Ergebnis oder wirft den Datenbankfehler. */
export async function ok<T>(request: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const { data, error } = await request;
  if (error) throw error;
  return data as T;
}

export const createCompany = (user: TestUser, name: string) =>
  ok<string>(user.client.rpc("create_company", { company_name: name }));

export async function createProject(user: TestUser, companyId: string, name = "Projekt"): Promise<string> {
  const row = await ok<{ id: string }>(
    user.client.from("projects").insert({ company_id: companyId, name, customer_name: "Kundin" }).select("id").single(),
  );
  return row.id;
}

export async function join(owner: TestUser, companyId: string, guest: TestUser, role: "admin" | "member"): Promise<void> {
  const token = await ok<string>(owner.client.rpc("create_invitation", { target_company: companyId, invite_role: role }));
  await ok(guest.client.rpc("accept_invitation", { token }));
}

export const documentRow = (companyId: string, projectId: string, extra: Record<string, unknown> = {}) => ({
  company_id: companyId,
  project_id: projectId,
  kind: "offer",
  file_name: "angebot.pdf",
  mime_type: "application/pdf",
  size_bytes: 1000,
  extraction_status: "done",
  extracted_text: "Geheimer Angebotstext",
  ...extra,
});

export const findingRow = (documentId: string, fingerprint: string, extra: Record<string, unknown> = {}) => ({
  engine: "rules",
  category: "unbilled_extra",
  title: "Zweite Steckdose nicht berechnet",
  what_found: "Text",
  why_notable: "Text",
  evidence: [{ documentId, quote: "zweite Steckdose", verified: true }],
  amount: 180,
  amount_basis: "Text",
  direction: "underbilled",
  confidence: 80,
  confidence_reason: "Text",
  fingerprint,
  ...extra,
});
