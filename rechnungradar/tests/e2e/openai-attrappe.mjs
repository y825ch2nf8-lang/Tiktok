/**
 * Nachgebauter OpenAI-Server für die Browser-Tests. Er zitiert eine Zeile aus der ersten E-Mail,
 * dazu ein erfundenes Zitat. Steht „Ausfall“ in einem Dateinamen, antwortet er mit einem Fehler.
 */
import { createServer } from "node:http";

const DOCUMENT = /<dokument kennung="(D\d+)" art="([^"]+)" datei="([^"]*)">\n([\s\S]*?)\n<\/dokument>/g;

const finding = (change) => ({
  category: "unbilled_extra", what_found: "In der E-Mail wird eine zusätzliche Leistung bestellt.", why_notable: "Auf der Rechnung ist sie nicht zu finden.",
  amount: null, amount_basis: "Kein Preis genannt", direction: "underbilled", confidence_reason: "Klare Bestellung per E-Mail.", ...change,
});

function answer(input) {
  const documents = [...input.matchAll(DOCUMENT)].map(([, id, kind, name, text]) => ({ id, kind, name, text }));
  if (documents.some(({ name }) => name.includes("Ausfall"))) return null;
  const mail = documents.find(({ kind }) => kind === "E-Mail") ?? documents[0];
  const quote = mail.text.split("\n").find((line) => /spiegel/i.test(line) && line.length > 25) ?? mail.text.split("\n")[0];
  return {
    findings: [
      finding({ title: "Von der KI gefunden: Wunsch aus der E-Mail", evidence: [{ document: mail.id, quote }], confidence: 88 }),
      finding({ title: "Von der KI erfunden", evidence: [{ document: mail.id, quote: "Diese Zeile steht in keinem Dokument." }], confidence: 97 }),
    ],
    checked_but_fine: ["Nettosumme geprüft und in Ordnung"],
  };
}

createServer((request, response) => {
  let raw = "";
  request.on("data", (chunk) => (raw += chunk));
  request.on("end", () => {
    const send = (status, body) => {
      response.writeHead(status, { "Content-Type": "application/json", "x-should-retry": "false" });
      response.end(JSON.stringify(body));
    };
    if (request.method === "GET") return send(200, { id: request.url.split("/").pop(), object: "model", created: 1, owned_by: "test" });
    const result = answer(JSON.parse(raw).input);
    if (!result) return send(429, { error: { message: "limit", type: "rate_limit", code: "rate_limit_exceeded" } });
    send(200, {
      id: "resp_test", object: "response", created_at: 1, status: "completed", model: "test",
      output: [{ id: "msg_1", type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: JSON.stringify(result), annotations: [] }] }],
    });
  });
}).listen(Number(process.argv[2]), "127.0.0.1");
