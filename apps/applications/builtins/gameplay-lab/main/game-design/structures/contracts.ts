import type { Issue } from "../shared/contracts";

export type JsonValue =
  null | boolean | number | string | JsonObject | JsonValue[];
export type JsonObject = { [key: string]: JsonValue };

export interface StructureRef {
  id: string;
  version: number;
}

export interface StructureDeclaration extends StructureRef {
  dataSchema: JsonObject;
  uiSchema?: JsonObject;
  defaults?: JsonValue;
}

export interface StructureRegistry {
  get(ref: StructureRef): StructureDeclaration | undefined;
  /** Issue paths are JSON Pointers into the data. The empty path denotes the root. */
  validate(ref: StructureRef, data: unknown): StructureIssue[];
}

export interface StructureIssue extends Issue {
  keyword: string;
}
