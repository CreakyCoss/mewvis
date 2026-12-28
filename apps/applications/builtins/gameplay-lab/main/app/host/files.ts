import {
  type ApplicationFileClient,
  type ApplicationFileInfo,
} from "@mewvis/app-sdk/files";
export type Files = Pick<
  ApplicationFileClient,
  | "stat"
  | "readText"
  | "writeText"
  | "readBinary"
  | "writeBinary"
  | "mkdir"
  | "list"
  | "roots"
  | "remove"
  | "reveal"
>;
export type FileInfo = ApplicationFileInfo;

export function hasCode(error: unknown, ...codes: string[]) {
  return (
    !!error &&
    typeof error === "object" &&
    "code" in error &&
    codes.includes(String(error.code))
  );
}
export function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
export async function ensureFolder(files: Files, path: string) {
  try {
    await files.mkdir(path);
  } catch (e) {
    if (
      !hasCode(e, "FILE_EXISTS") ||
      (await files.stat(path)).type !== "directory"
    )
      throw e;
  }
}
