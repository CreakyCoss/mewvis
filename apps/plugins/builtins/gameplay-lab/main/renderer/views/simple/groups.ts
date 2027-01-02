import { byId, type EditTarget, type Rule } from "../../../editor/protocol";
import type { EditSnapshot } from "../../contracts";
import { ruleList } from "../shared/rules";
import type { Field } from "../shared/fields";

export type FieldGroup = {
  id: string;
  tab: string;
  name: string;
  fields: Field[];
};
function matches(a: EditTarget, b: EditTarget) {
  return (
    a.kind === b.kind &&
    a.id === b.id &&
    a.sceneId === b.sceneId &&
    a.prototypeId === b.prototypeId
  );
}
// A flat group name remains a single tab. Multi-object groups use a short
// category prefix. All bindings and links still come from the game document.
export function groupFields(fields: Field[]) {
  const groups = new Map<string, FieldGroup>();
  for (const f of fields) {
    const id = f.group || "常用设置";
    let group = groups.get(id);
    if (!group) {
      const [tab, ...title] = id.split(" / ");
      group = { id, tab, name: title.join(" / ") || tab, fields: [] };
      groups.set(id, group);
    }
    group.fields.push(f);
  }
  return [...groups.values()];
}

export function focusedGroup(
  snap: EditSnapshot,
  groups: FieldGroup[],
  preferred?: string,
) {
  const { target } = snap;
  const direct = groups.filter((g) =>
    g.fields.some((f) => matches(f.target, target)),
  );
  if (direct.length) return direct.find((g) => g.id === preferred) ?? direct[0];
  if (target.kind === "node" || target.kind === "rule") {
    // A parameter can be read by the node itself, or by an action it owns.
    const related = [target];
    if (target.kind === "node") {
      const scene = byId(snap.game.scenes, snap.sceneId)!;
      for (const rule of scene.rules)
        if (rule.ownerId === target.id)
          related.push({ kind: "rule", id: rule.id, sceneId: snap.sceneId });
    }
    for (const t of related) {
      const deps = snap.references(t).dependencies;
      const found = groups.find((g) =>
        g.fields.some((f) => deps.some((d) => matches(f.target, d.target))),
      );
      if (found) return found;
    }
  }
  return groups[0];
}

export function linkedRules(snap: EditSnapshot, group: FieldGroup) {
  const links = new Map<string, { target: EditTarget; rule: Rule }>();
  for (const field of group.fields) {
    for (const { source, kind } of snap.references(field.target).uses) {
      if (
        source.kind !== "rule" ||
        (field.target.kind === "node" && kind !== "owner")
      )
        continue;
      const rule = byId(ruleList(snap, source), source.id);
      if (rule)
        links.set(
          JSON.stringify([source.sceneId, source.prototypeId, source.id]),
          { target: source, rule },
        );
    }
  }
  return [...links.values()];
}
