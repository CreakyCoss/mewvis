import type { ApplicationFileClient } from "@mewvis/app-sdk/files";
import { parseDesignProject } from "./design-project";
import { parseProjectDocument } from "./document";
import { readSnapshot, type FileSnapshot } from "./incompatible";
import { projectDesignFile, projectMetadataFile, projectFile } from "./paths";

type Files = Pick<ApplicationFileClient, "stat" | "readText">;
const maxBytes = 4 * 1024 * 1024;

export interface ProjectFileSnapshot extends FileSnapshot {
  path: string;
}

export async function readProjectFiles(
  files: Files,
  location: { workspaceId: string; path: string },
  snapshots: ProjectFileSnapshot[] = [],
) {
  async function read(path: string) {
    const file = await readSnapshot(files, path, maxBytes);
    snapshots.push({ ...file, path });
    return file.text;
  }
  let metadata: string | undefined;
  try {
    metadata = await read(projectMetadataFile(location.path));
  } catch (error) {
    if ((error as { code?: string }).code !== "FILE_NOT_FOUND") throw error;
  }
  if (metadata !== undefined) {
    const design = await read(projectDesignFile(location.path));
    return parseDesignProject(
      JSON.parse(metadata),
      JSON.parse(design),
      location,
    );
  }
  return parseProjectDocument(
    JSON.parse(await read(projectFile(location.path))),
    location,
  );
}
