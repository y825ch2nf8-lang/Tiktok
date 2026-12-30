import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { anonymous, createCompany, createProject, createUser, documentRow, join, localKeys, ok, type TestUser } from "./umgebung";

const pdf = new Blob([readFileSync("tests/fixtures/angebot.pdf")], { type: "application/pdf" });
const upload = (user: TestUser, path: string, file = pdf, type = "application/pdf") =>
  user.client.storage.from("documents").upload(path, file, { contentType: type });

let inhaber: TestUser;
let mitarbeit: TestUser;
let fremd: TestUser;
let folder: string;

beforeAll(async () => {
  [inhaber, mitarbeit, fremd] = await Promise.all(["Ina", "Mio", "Fremd"].map(createUser)) as [TestUser, TestUser, TestUser];
  const company = await createCompany(inhaber, "Datei GmbH");
  await join(inhaber, company, mitarbeit, "member");
  await createCompany(fremd, "Fremd AG");
  folder = `${company}/${await createProject(inhaber, company)}`;
});

describe("Dateispeicher", () => {
  it("nimmt Dateien im eigenen Projekt an und gibt sie dem Team", async () => {
    const path = `${folder}/dokument-1/angebot.pdf`;
    expect((await upload(inhaber, path)).error).toBeNull();
    const file = await ok<Blob>(mitarbeit.client.storage.from("documents").download(path));
    expect(file.size).toBe(pdf.size);
  });

  it("verweigert Fremden Lesen, Hochladen, Links und Löschen", async () => {
    const path = `${folder}/dokument-2/angebot.pdf`;
    await ok(upload(inhaber, path));
    const bucket = fremd.client.storage.from("documents");
    expect((await bucket.download(path)).error).not.toBeNull();
    expect((await bucket.createSignedUrl(path, 60)).error).not.toBeNull();
    expect((await bucket.list(`${folder}/dokument-2`)).data).toEqual([]);
    expect((await upload(fremd, `${folder}/dokument-3/angebot.pdf`)).error).not.toBeNull();
    expect((await bucket.remove([path])).data ?? []).toEqual([]);
    expect((await inhaber.client.storage.from("documents").download(path)).error).toBeNull();
  });

  it("ist ohne Anmeldung verschlossen", async () => {
    const path = `${folder}/dokument-1/angebot.pdf`;
    expect((await anonymous().storage.from("documents").download(path)).error).not.toBeNull();
    const response = await fetch(`${localKeys().API_URL}/storage/v1/object/public/documents/${path}`);
    expect(response.ok).toBe(false);
  });

  it("lehnt falsche Dateitypen, zu große Dateien und falsche Ordner ab", async () => {
    const html = new Blob(["<script>alert(1)</script>"], { type: "text/html" });
    expect((await upload(inhaber, `${folder}/dokument-4/x.html`, html, "text/html")).error).not.toBeNull();
    const big = new Blob([new Uint8Array(20 * 1024 * 1024 + 1)], { type: "application/pdf" });
    expect((await upload(inhaber, `${folder}/dokument-5/x.pdf`, big)).error).not.toBeNull();
    expect((await upload(inhaber, `${folder}/x.pdf`)).error).not.toBeNull();
    expect((await upload(inhaber, `kaputt/pfad/dokument/x.pdf`)).error).not.toBeNull();
  });

  it("lässt eine Datei nicht überschreiben", async () => {
    const path = `${folder}/dokument-6/angebot.pdf`;
    await ok(upload(inhaber, path));
    expect((await inhaber.client.storage.from("documents").upload(path, pdf, { upsert: true, contentType: "application/pdf" })).error).not.toBeNull();
  });

  it("lässt Mitarbeitende nur eigene Dateien löschen", async () => {
    const chef = `${folder}/dokument-7/angebot.pdf`;
    const eigene = `${folder}/dokument-8/angebot.pdf`;
    await ok(upload(inhaber, chef));
    await ok(upload(mitarbeit, eigene));
    expect((await mitarbeit.client.storage.from("documents").remove([chef])).data ?? []).toEqual([]);
    expect((await mitarbeit.client.storage.from("documents").remove([eigene])).data).toHaveLength(1);
    expect((await inhaber.client.storage.from("documents").remove([chef])).data).toHaveLength(1);
  });

  it("entscheidet bei Datei und Eintrag immer gleich, wer löschen darf", async () => {
    const [company] = folder.split("/") as [string, string];
    const vonMio = await createProject(mitarbeit, company, "Projekt von Mio");
    const vonIna = folder.split("/")[1] as string;
    const add = async (user: TestUser, project: string) => {
      const id = crypto.randomUUID();
      const path = `${company}/${project}/${id}/angebot.pdf`;
      await ok(upload(user, path));
      await ok(user.client.from("documents").insert(documentRow(company, project, { id, storage_path: path })));
      return { id, path };
    };
    const cases = [
      { actor: mitarbeit, uploader: inhaber, project: vonMio, allowed: true },
      { actor: mitarbeit, uploader: mitarbeit, project: vonIna, allowed: true },
      { actor: mitarbeit, uploader: inhaber, project: vonIna, allowed: false },
      { actor: inhaber, uploader: mitarbeit, project: vonMio, allowed: true },
      { actor: fremd, uploader: mitarbeit, project: vonMio, allowed: false },
    ];
    for (const { actor, uploader, project, allowed } of cases) {
      const { id, path } = await add(uploader, project);
      const file = (await actor.client.storage.from("documents").remove([path])).data ?? [];
      const row = await ok<unknown[]>(actor.client.from("documents").delete().eq("id", id).select("id"));
      expect({ file: file.length, row: row.length }).toEqual(allowed ? { file: 1, row: 1 } : { file: 0, row: 0 });
    }
  });
});
