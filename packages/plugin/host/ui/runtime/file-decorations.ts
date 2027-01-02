import { createContext, useContext, useEffect, useState } from "react";

type Decoration = {
  path: string;
  label: string;
  title?: string;
  className?: string;
};
export type DecorationProvider = (
  workspacePath: string,
) => Promise<readonly Decoration[]>;
type Decorations = Map<string, (Decoration & { source: string })[]>;

export const DecorationContext = createContext<
  ReadonlyMap<string, DecorationProvider>
>(new Map());
const empty: Decorations = new Map();

/** One query per enabled provider and file-list refresh, never one query per file. */
export const useWorkspaceFileDecorations = (
  workspacePath: string,
  files: readonly unknown[],
) => {
  const providers = useContext(DecorationContext);
  const [snapshot, setSnapshot] = useState<{
    providers: typeof providers;
    workspacePath: string;
    decorations: Decorations;
  }>();
  useEffect(() => {
    if (!workspacePath || !providers.size || !files.length) return;
    let current = true;
    const resolve = async () => {
      const results = await Promise.allSettled(
        Array.from(providers, async ([source, load]) => ({
          source,
          items: await load(workspacePath),
        })),
      );
      if (!current) return;
      const decorations: Decorations = new Map();
      for (const result of results) {
        if (result.status !== "fulfilled") continue;
        const { source, items } = result.value;
        for (const item of items) {
          const row = decorations.get(item.path) ?? [];
          row.push({ ...item, source });
          decorations.set(item.path, row);
        }
      }
      setSnapshot({ providers, workspacePath, decorations });
    };
    void resolve();
    return () => {
      current = false;
    };
  }, [providers, workspacePath, files]);
  return files.length &&
    snapshot?.providers === providers &&
    snapshot.workspacePath === workspacePath
    ? snapshot.decorations
    : empty;
};
