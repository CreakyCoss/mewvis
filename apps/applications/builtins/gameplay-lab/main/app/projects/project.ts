import type { Diagnostic, Game } from "../../editor/protocol";
import type { Workspace } from "../host/workspaces";

export type ProjectAsset = { id: string; type: string; path: string };
export type ProjectFile = {
  formatVersion: 1;
  name: string;
  game: Game;
  assets: ProjectAsset[];
};
/** Blob versions are immutable. An unreadable resource retains its manifest entry. */
export type Asset = Readonly<ProjectAsset & { blob?: Blob }>;
export type Content = Readonly<{
  name: string;
  game: Game;
  assets: readonly Asset[];
}>;
export type DiskBase = {
  raw: string;
  size: number;
  modifiedAt: number;
  assets: readonly Asset[];
};
export type OpenedProject = {
  workspace: Workspace;
  content: Content;
  base: DiskBase;
  diagnostics: Diagnostic[];
  readOnly: boolean;
};
export type ProjectListItem = {
  workspace: Workspace;
  title: string;
  lastUsed?: number;
  issue?: string;
};
export type DraftInfo = {
  id: string;
  name: string;
  revision: number;
  workspaceId: string | null;
  modifiedAt: number | null;
  updatedAt: number;
};
export type DraftLibrary = {
  list(): Promise<DraftInfo[]>;
  read(id: string): Promise<{ content: Content; readOnly?: boolean }>;
  discard(id: string): Promise<void>;
};
export type Receipt = {
  workspace: Workspace;
  base: DiskBase;
  verified: boolean;
  notice?: string;
};
export type Reservation = Readonly<{ workspace: Workspace }>;
export class ProjectError extends Error {
  constructor(
    readonly code: string,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}
export function sameContent(a: Content, b: Content) {
  return (
    a === b ||
    (a.name === b.name &&
      sameGame(a, b) &&
      a.assets.length === b.assets.length &&
      a.assets.every((entry, i) => {
        const other = b.assets[i];
        return (
          entry === other ||
          (entry.id === other.id &&
            entry.type === other.type &&
            entry.blob === other.blob &&
            entry.path === other.path)
        );
      }))
  );
}
function sameGame(a: Content, b: Content) {
  return a.game === b.game || JSON.stringify(a.game) === JSON.stringify(b.game);
}
