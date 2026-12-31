import { pdf } from "@react-pdf/renderer";
import { buildSample } from "../scripts/beispiele/bauen";
import { SAMPLES } from "../scripts/beispiele/inhalte";

export async function createSample(key: string | undefined, file: string | undefined): Promise<ArrayBuffer | null> {
  const project = SAMPLES.find((entry) => entry.key === key);
  const content = project?.documents.find((entry) => entry.file === file);
  if (!project || !content) return null;
  const data = await buildSample(project, content, async (element) => new Uint8Array(await (await pdf(element).toBlob()).arrayBuffer()));
  return new Uint8Array(data).buffer;
}
