import type { NarrativeModel } from "../../../game-design/gameplays/branching-story/model";

export const storyNodeWidth = 176;
export const storyNodeHeight = 90;
const columnStep = 270;
const rowStep = 148;
const inset = 32;

export function storyGraphLayout(model: NarrativeModel) {
  const byId = new Map(model.nodes.map((node) => [node.id, node]));
  const depths = new Map<string, number>();
  const pending = byId.has(model.startNode) ? [model.startNode] : [];
  if (pending.length) depths.set(model.startNode, 0);
  for (let i = 0; i < pending.length; i++) {
    const id = pending[i];
    const node = byId.get(id)!;
    if (node.ending) continue;
    for (const { target } of node.choices) {
      if (!byId.has(target) || depths.has(target)) continue;
      depths.set(target, depths.get(id)! + 1);
      pending.push(target);
    }
  }
  const disconnected = Math.max(0, ...depths.values()) + (depths.size ? 1 : 0);
  const columns = new Map<number, number>();
  const nodes = model.nodes.map((node) => {
    const depth = depths.get(node.id);
    const column = depth ?? disconnected;
    const row = columns.get(column) ?? 0;
    columns.set(column, row + 1);
    return {
      node,
      x: inset + column * columnStep,
      y: inset + row * rowStep,
      reachable: depth !== undefined,
      unresolved: node.choices.filter(({ target }) => !byId.has(target)).length,
    };
  });
  const placements = new Map(nodes.map((item) => [item.node.id, item]));
  const edges = nodes.flatMap((from) => {
    if (from.node.ending) return [];
    const targets = new Set(from.node.choices.map(({ target }) => target));
    return [...targets].flatMap((id) => {
      const to = placements.get(id);
      return to ? [{ from, to }] : [];
    });
  });
  return {
    nodes,
    edges,
    width: Math.max(320, ...nodes.map(({ x }) => x + storyNodeWidth + inset)),
    height: Math.max(236, ...nodes.map(({ y }) => y + storyNodeHeight + inset)),
  };
}
