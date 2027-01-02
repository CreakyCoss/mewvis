import {
  freeze,
  type CompiledGame,
  type Game,
  type Node,
  type ScenePlan,
  type SourceRule,
} from "../../protocol";
import { Problem } from "../document";
import { validate } from "../validation";
import type { Registry } from "../registry";

// Freezing a Map does not disable set/delete. Only expose the lookup operation.
function lookup<T>(map: Map<string, T>) {
  return Object.freeze({ get: (id: string) => map.get(id) });
}
export function compile(registry: Registry, input: Game): CompiledGame {
  const { diagnostics, playable } = validate(registry, input, "run");
  if (!playable) {
    const error = diagnostics.find((d) => d.blocks.includes("play"))!;
    throw new Problem(error.code, error.message, error.path);
  }
  const game = freeze(structuredClone(input));
  const plans = new Map<string, ScenePlan>();
  for (const s of game.scenes) {
    const nodes: ScenePlan["nodes"] = [];
    function add(node: Node, parent?: string) {
      nodes.push({ node, parent });
      node.children?.forEach((n) => add(n, node.id));
    }
    add(s.root);
    const listeners = new Map<string, SourceRule[]>();
    const entries: SourceRule[] = [
      ...game.prototypes.flatMap((p) =>
        p.rules.map((rule) => ({ rule, prototypeId: p.id })),
      ),
      ...s.rules.map((rule) => ({ rule })),
    ];
    for (const entry of entries.sort(
      (a, b) => (b.rule.priority ?? 0) - (a.rule.priority ?? 0),
    )) {
      const type = entry.rule.on.type;
      const list = listeners.get(type) ?? [];
      list.push(entry);
      listeners.set(type, list);
    }
    for (const list of listeners.values()) freeze(list);
    plans.set(s.id, freeze({ nodes, listeners: lookup(listeners) }));
  }
  return freeze({ game, plans: lookup(plans) });
}
