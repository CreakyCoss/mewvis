import {
  byId,
  nodes,
  type Change,
  type Game,
  type Trace,
} from "../../editor/protocol";

// Match effects within the same operation by owner, field, source and occurrence.
// A newly inserted charge must never be compared with an unrelated reward.
function index(frames: Trace[]) {
  const entries = new Map<string, Change>();
  const counts = new Map<string, number>();
  for (const change of frames.flatMap((t) => t.changes)) {
    if (change.kind !== "global" && change.kind !== "attribute") continue;
    const { source, kind, key, subject, sceneId, origin } = change;
    const base = JSON.stringify([
      source,
      sceneId,
      kind,
      typeof subject === "number" ? ["instance", origin] : subject,
      key,
    ]);
    const i = counts.get(base) ?? 0;
    counts.set(base, i + 1);
    entries.set(base + "#" + i, change);
  }
  return entries;
}
export function ledger(game: Game, records: Trace[], previous?: Trace[]) {
  const current = index(records),
    old = index(previous ?? []);
  return [...new Set([...current.keys(), ...old.keys()])].map((key) => {
    const now = current.get(key),
      before = old.get(key);
    const c = now ?? before!;
    const scene = byId(game.scenes, c.sceneId ?? "");
    const owner =
      scene && typeof c.subject === "string"
        ? byId(nodes(scene.root), c.subject)?.name
        : undefined;
    const def =
      c.kind === "global"
        ? byId(game.globals, c.key!)
        : (byId(scene?.attributes ?? [], c.key!) ??
          byId(game.attributes, c.key!));
    const label = [owner, def?.label ?? c.key].filter(Boolean).join(" · ");
    const different =
      !!previous &&
      (!now ||
        !before ||
        now.before !== before.before ||
        now.after !== before.after);
    return { label, now, before, different };
  });
}
