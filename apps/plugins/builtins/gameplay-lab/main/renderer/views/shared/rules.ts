import {
  byId,
  nodes,
  isObject,
  type Rule,
  type EditTarget,
} from "../../../editor/protocol";
import type { EditSnapshot } from "../../contracts";
export function labelRule(snap: EditSnapshot, r: Rule) {
  const owner =
    r.ownerId &&
    byId(nodes(byId(snap.game.scenes, snap.sceneId)!.root), r.ownerId);
  const event =
    snap
      .describe()
      .definitions.find((d) => d.kind === "event" && d.type === r.on.type)
      ?.label ?? r.on.type;
  const title = r.on.args.label;
  const label =
    typeof title === "string"
      ? title
      : isObject(title) &&
          Array.isArray(title.text) &&
          typeof title.text[0] === "string"
        ? title.text[0]
        : "";
  return (
    (label && isObject(title) && Array.isArray(title.text)
      ? title.text
          .filter((s) => typeof s === "string")
          .join("")
          .split(" · ")[0]
      : label) || (owner ? owner.name + " · " : "") + event
  );
}
export function ruleList(snap: EditSnapshot, t: EditTarget) {
  return (
    (t.prototypeId
      ? byId(snap.game.prototypes, t.prototypeId)
      : t.sceneId
        ? byId(snap.game.scenes, t.sceneId)
        : snap.game
    )?.rules ?? []
  );
}
