import { useState } from "react";
import {
  byId,
  isObject,
  nodes,
  type FieldSpec,
  type Node,
  type Value,
} from "../../../editor/protocol";
import type { EditReceipt, EditSnapshot } from "../../contracts";
import { feedback } from "./Input";

export function nodeChoices(root: Node, source: Node, spec?: FieldSpec) {
  const list = nodes(root);
  const parent = (child: Node) => list.find((n) => n.children?.includes(child));
  const types = spec?.targetTypes;
  if (types?.includes("graph.passage")) {
    const passage = parent(source);
    const flow =
      source.type === "graph.flow" ? source : passage && parent(passage);
    return flow?.children?.filter((n) => n.type === "graph.passage") ?? [];
  }
  if (types?.includes("grid.route"))
    return (
      parent(source)?.children?.filter((n) => n.type === "grid.route") ?? []
    );
  return list.filter((n) => !types || types.includes(n.type));
}
export function ReferenceField({
  name,
  value,
  spec,
  snap,
  source,
  submit,
}: {
  name: string;
  value?: Value;
  spec?: FieldSpec;
  snap: EditSnapshot;
  source: Node;
  submit: (v: Value) => EditReceipt;
}) {
  const [error, setError] = useState("");
  const id = isObject(value) ? String(value.id ?? "") : "";
  const root = byId(snap.game.scenes, snap.sceneId)!.root;
  const kind = spec?.kind === "asset" ? "asset" : "node";
  const choices =
    kind === "node"
      ? nodeChoices(root, source, spec)
      : snap.assetIds.map((id) => ({ id, name: id }));
  return (
    <label className="gs-field">
      <span>{name}</span>
      <select
        aria-label={name}
        value={id}
        disabled={snap.readOnly || !choices.length}
        onChange={(e) =>
          setError(feedback(submit({ ref: kind, id: e.target.value })))
        }
      >
        <option value="" disabled>
          {choices.length ? "请选择" : "暂无可用目标"}
        </option>
        {id && !byId(choices, id) && (
          <option value={id} disabled>
            未找到 · {id}
          </option>
        )}
        {choices.map((n) => (
          <option key={n.id} value={n.id}>
            {n.name}
          </option>
        ))}
      </select>
      {error && <small role="alert">{error}</small>}
    </label>
  );
}
