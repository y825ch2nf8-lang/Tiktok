/**
 * Kleiner Leser für die XML-Dateien in .docx und .xlsx.
 * Läuft in Browser und Node gleich, löst keine externen Verweise auf (kein XXE möglich).
 */
export interface XmlHandler {
  open?(name: string, attributes: Record<string, string>): void;
  close?(name: string): void;
  text?(value: string): void;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export function decodeEntities(value: string): string {
  if (!value.includes("&")) return value;
  return value.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,4});/gi, (match, entity: string) => {
    if (entity.startsWith("#")) {
      const code = entity[1]?.toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    }
    return ENTITIES[entity.toLowerCase()] ?? match;
  });
}

const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<![^>]*>|<(\/?)([\w.:-]+)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)/g;
const ATTRIBUTE = /([\w.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** Namen ohne Präfix: „w:p“ wird zu „p“. */
const localName = (name: string) => name.slice(name.indexOf(":") + 1);

export function walkXml(xml: string, handler: XmlHandler): void {
  for (const match of xml.matchAll(TOKEN)) {
    const [, cdata, slash, rawName, rawAttributes = "", text] = match;
    if (text !== undefined) {
      handler.text?.(decodeEntities(text));
    } else if (cdata !== undefined) {
      handler.text?.(cdata);
    } else if (rawName !== undefined) {
      const name = localName(rawName);
      if (slash) {
        handler.close?.(name);
        continue;
      }
      const attributes: Record<string, string> = {};
      for (const attribute of rawAttributes.matchAll(ATTRIBUTE)) {
        attributes[localName(attribute[1] ?? "")] = decodeEntities(attribute[2] ?? attribute[3] ?? "");
      }
      handler.open?.(name, attributes);
      if (rawAttributes.trimEnd().endsWith("/")) handler.close?.(name);
    }
  }
}
