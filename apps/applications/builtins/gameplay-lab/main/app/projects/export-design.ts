import {
  getApplicationFileClient,
  type ApplicationFileClient,
} from "@mewvis/app-sdk/files";
import {
  designDocument,
  type DocumentModel,
  exportDesignDocument,
} from "../../game-design/document";
import { uid } from "../../game-design/shared/utils";
import type { Project } from "./model";

export async function exportProjectDesign(
  project: Project<DocumentModel>,
  files: Pick<
    ApplicationFileClient,
    "mkdir" | "writeText"
  > = getApplicationFileClient(),
) {
  const text = exportDesignDocument(designDocument(project.model));
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const directory = `${project.path}/exports/${timestamp}-${uid("export")}`;
  await files.mkdir(directory);
  const path = `${directory}/design.json`;
  await files.writeText(path, text);
  return path;
}
