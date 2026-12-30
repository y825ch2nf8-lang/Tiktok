/** Bietet eine Datei zum Speichern an. Es wird nichts verschickt, die Datei entsteht auf dem Gerät. */
export function saveFile(data: Blob, fileName: string): void {
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // Safari braucht die Adresse noch einen Moment, nachdem der Klick ausgelöst wurde.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
