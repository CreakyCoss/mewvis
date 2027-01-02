import {
  byId,
  freeze,
  readPath,
  type EditTarget,
  type Game,
  type Inspection,
  type Node,
  type Rule,
  type Scene,
} from "../protocol";
import { indexGame, key, references } from "./references";
import type { Registry } from "./registry";
import { behaviorIssue, ruleSubject } from "./registry/behavior";
import { validate } from "./validation";

export function referenceReport(
  registry: Registry,
  game: Game,
  target: EditTarget,
  index = indexGame(game),
) {
  return references(
    index,
    target,
    Object.entries(game.requires).every(
      ([id, v]) => registry.catalog.modules[id] === v,
    ),
  );
}

export function inspect(
  registry: Registry,
  game: Game,
  target: EditTarget,
): Inspection {
  const index = indexGame(game);
  const path = index.objects.get(key(target))?.path;
  const current = path && readPath(game, path);
  const sceneId = target.kind === "scene" ? target.id : target.sceneId;
  const component = (node?: Node) =>
    node &&
    registry.catalog.definitions.find(
      (d) => d.kind === "component" && d.type === node.type,
    );
  const definition =
    target.kind === "node" || target.kind === "prototype"
      ? component(current as Node | undefined)
      : undefined;
  const children =
    target.kind === "node" && definition
      ? registry.catalog.definitions.filter(
          (d) =>
            d.kind === "component" &&
            d.creation !== "instance" &&
            d.type !== "core.root" &&
            (!d.parents || d.parents.includes(definition.type)) &&
            (!definition.children || definition.children.includes(d.type)),
        )
      : [];
  const gameRule =
    target.kind === "game" ||
    (target.kind === "rule" && !sceneId && !target.prototypeId);
  const actor =
    target.kind === "rule" && current
      ? component(
          ruleSubject(
            game,
            current as Rule,
            sceneId ? byId(game.scenes, sceneId) : undefined,
            target.prototypeId,
          ),
        )
      : target.kind === "scene"
        ? component((current as Scene | undefined)?.root)
        : definition;
  const behaviors =
    current && (actor || gameRule)
      ? registry.catalog.definitions.filter(
          (d) =>
            d.kind !== "component" &&
            d.kind !== "capability" &&
            !behaviorIssue(d, gameRule ? "game" : "scene", actor),
        )
      : [];
  const candidates = [...index.objects.values()]
    .map((x) => x.target)
    .filter((x) => !x.sceneId || x.sceneId === sceneId);
  return freeze({
    target: { ...target },
    definition,
    children,
    behaviors,
    candidates,
    references: referenceReport(registry, game, target, index),
    diagnostics: validate(registry, game).diagnostics.filter(
      (d) => d.source && key(target) === key(d.source),
    ),
  });
}
