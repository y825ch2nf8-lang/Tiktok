import { AbsoluteFill } from "remotion";
import { BuehneRahmen } from "./buehne";
import { AB } from "./film";
import { F } from "./marke";
import "./schrift";
import { Zeitstrahl } from "./szenen/1-Zeitstrahl";
import { Ablauf } from "./szenen/2-Ablauf";
import { Beispiel } from "./szenen/3-Beispiel";
import { Entscheiden } from "./szenen/4-Entscheiden";
import { Nutzen } from "./szenen/5-Nutzen";
import { Schluss } from "./szenen/6-Schluss";
import { Grundradar } from "./teile/Grundradar";
import { Kopf } from "./teile/Kopf";
import { Untertitel } from "./teile/Untertitel";

export function Film() {
  return (
    <BuehneRahmen>
      <AbsoluteFill style={{ background: F.seite, overflow: "hidden" }}>
        <Grundradar von={18.75} bis={AB.schluss} />
        <Zeitstrahl />
        <Kopf von={18.75} bis={AB.schluss} />
        <Ablauf />
        <Beispiel />
        <Entscheiden />
        <Nutzen />
        <Schluss />
        <Untertitel />
      </AbsoluteFill>
    </BuehneRahmen>
  );
}
