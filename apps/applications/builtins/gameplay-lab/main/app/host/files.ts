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
