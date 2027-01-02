import {
  byId,
  nodeById,
  type Description,
  type Game,
  type Rule,
  type Scene,
  type Scope,
} from "../../protocol";

export function ruleSubject(
  game: Game,
  rule: Rule,
  scene?: Scene,
  prototypeId?: string,
) {
  const prototype = prototypeId ?? rule.ownerPrototypeId;
  if (prototype) return byId(game.prototypes, prototype);
  return scene && rule.ownerId ? nodeById(scene, rule.ownerId) : undefined;
}

/** Both the authoring menu and validation use the actor's declared capabilities. */
export function behaviorIssue(
  behavior: Description,
  domain: Scope,
  component?: Description,
) {
  if (
    behavior.domain &&
    behavior.domain !== "both" &&
    behavior.domain !== domain
  )
    return {
      code: "DOMAIN_MISMATCH",
      message: "行为的作用域不正确 · " + behavior.label,
    };
  if (behavior.requires?.some((cap) => !component?.provides?.includes(cap)))
    return {
      code: "MISSING_CAPABILITY",
      message: "对象缺少能力 · " + behavior.label,
    };
}
