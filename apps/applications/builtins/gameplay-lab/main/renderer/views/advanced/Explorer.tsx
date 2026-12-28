import { useState, type CSSProperties, type ReactNode } from "react";
import { Layers, Plus } from "lucide-react";
import {
  sameTarget,
  type EditTarget,
  type Node,
  type Rule,
} from "../../../editor/protocol";
import { labelRule, nodeTarget, type InspectorProps } from "./tools";
import type { DefKind } from "./DefinitionSheet";
export function Explorer({
  snap,
  scene,
  host,
  add,
  select,
}: InspectorProps & { add: (kind: DefKind) => void; select: () => void }) {
  const [search, find] = useState("");
  const { game } = snap;
  const sceneId = scene.id;
  const item = (t: EditTarget, label: string, level = 0) => {
    const selected = sameTarget(t, snap.target);
    if (
      search.trim() &&
      !(label + " " + t.id).toLowerCase().includes(search.trim().toLowerCase())
    )
      return null;
    return (
      <button
        className="gs-tree-row"
        key={JSON.stringify(t)}
        style={{ "--level": Math.min(6, level) } as CSSProperties}
        aria-current={selected}
        title={label + " · " + t.id}
        onClick={() => {
          host.focus(t);
          select();
        }}
      >
        {label}
      </button>
    );
  };
  const draw = (n: Node, depth = 0): ReactNode => (
    <div key={n.id}>
      {item(nodeTarget(sceneId, n.id), n.name, depth)}
      {n.children?.map((c) => draw(c, depth + 1))}
    </div>
  );
  const group = (
    title: string,
    items: ReactNode[],
    expand: boolean,
    active: boolean,
    kind?: DefKind,
  ) => {
    if (!items.length && !kind) return null;
    return (
      <details key={title} open={!!search.trim() || expand || active}>
        <summary>
          {title} · {items.length}
        </summary>
        {items}
        {kind && (
          <button
            className="gs-tree-row gs-insert"
            onClick={() => add(kind)}
            disabled={snap.readOnly}
          >
            <Plus />
            新增{title}
          </button>
        )}
      </details>
    );
  };
  const { kind, sceneId: local, prototypeId } = snap.target;
  const rules = (
    list: Rule[],
    owner: { sceneId?: string; prototypeId?: string },
  ) =>
    list.map((r) =>
      item({ kind: "rule", id: r.id, ...owner }, labelRule(snap, r)),
    );
  return (
    <aside className="gs-explorer">
      <h2>
        <Layers />
        游戏结构
      </h2>
      <input
        type="search"
        className="gs-search"
        aria-label="查找对象或规则"
        placeholder="查找对象或规则"
        value={search}
        onChange={(e) => find(e.target.value)}
      />
      {item({ kind: "game", id: "game" }, game.title)}
      {item({ kind: "scene", id: sceneId }, scene.name)}
      <details open>
        <summary>组件</summary>
        {draw(scene.root)}
      </details>
      {group(
        "参数",
        [
          ...game.parameters.map((p) =>
            item({ kind: "param", id: p.id }, "整局 · " + p.label),
          ),
          ...scene.parameters.map((p) =>
            item({ kind: "param", sceneId, id: p.id }, p.label),
          ),
        ],
        scene.parameters.length < 7,
        kind === "param",
        "param",
      )}
      {group(
        "属性",
        [
          ...game.attributes.map((p) =>
            item({ kind: "attribute", id: p.id }, "整局 · " + p.label),
          ),
          ...scene.attributes.map((p) =>
            item({ kind: "attribute", sceneId, id: p.id }, p.label),
          ),
        ],
        false,
        kind === "attribute",
        "attribute",
      )}
      {group(
        "场景规则",
        rules(scene.rules, { sceneId }),
        false,
        kind === "rule" && !!local,
      )}
      {group(
        "全局变量",
        game.globals.map((p) => item({ kind: "global", id: p.id }, p.label)),
        false,
        kind === "global",
        "global",
      )}
      {group(
        "原型",
        game.prototypes.map((p) => (
          <div key={p.id}>
            {item({ kind: "prototype", id: p.id }, p.name)}
            {rules(p.rules, { prototypeId: p.id })}
          </div>
        )),
        false,
        !!prototypeId || kind === "prototype",
        "prototype",
      )}
      {group(
        "整局规则",
        rules(game.rules ?? [], {}),
        false,
        kind === "rule" && !local && !prototypeId,
      )}
      {group(
        "简易字段",
        [
          ...(game.authoring?.fields?.map((f) =>
            item({ kind: "field", id: f.id }, f.label),
          ) ?? []),
          ...(scene.authoring?.fields?.map((f) =>
            item({ kind: "field", sceneId, id: f.id }, f.label),
          ) ?? []),
        ],
        false,
        kind === "field",
      )}
    </aside>
  );
}
