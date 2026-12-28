import { Plus, ArrowUp, ArrowDown, Copy, Trash2, BookOpen } from "lucide-react";
import {
  byId,
  isObject,
  nodes,
  type EditCommand,
  type FieldSpec,
  type Node,
  type Value,
  type Prototype,
} from "../../../editor/protocol";
import { Input } from "../shared/Input";
import {
  defaultValue,
  labelRule,
  makeNode,
  nodeTarget,
  type InspectorProps,
} from "./tools";
import { ValueControl } from "./Values";

export function AddChildren({
  ctx,
  parent,
}: {
  ctx: InspectorProps;
  parent: Node;
}) {
  const { snap, scene, perform } = ctx;
  const sceneId = scene.id;
  const choices = snap.inspect(nodeTarget(sceneId, parent.id)).children;
  function add(type: string) {
    const node = makeNode(snap, scene, parent, type);
    perform(
      { type: "insertNode", sceneId, parentId: parent.id, node },
      nodeTarget(sceneId, node.id),
    );
  }
  if (!choices.length) return null;
  return (
    <section className="gs-stack">
      <h3>添加子组件</h3>
      <div className="gs-button-row">
        {choices.map((d) => (
          <button
            key={d.type}
            disabled={snap.readOnly}
            onClick={() => add(d.type)}
          >
            <Plus />
            {d.label}
          </button>
        ))}
      </div>
    </section>
  );
}
function Structure({ ctx, node }: { ctx: InspectorProps; node: Node }) {
  const { snap, scene, perform } = ctx;
  const sceneId = scene.id,
    all = nodes(scene.root);
  const parent = all.find((n) => n.children?.includes(node));
  if (!parent) return null;
  const subtree = nodes(node);
  const def = snap
    .describe()
    .definitions.find((d) => d.kind === "component" && d.type === node.type);
  const choices = all.filter((p) => {
    if (subtree.includes(p) || (def?.parents && !def.parents.includes(p.type)))
      return false;
    const allowed = snap
      .describe()
      .definitions.find(
        (d) => d.kind === "component" && d.type === p.type,
      )?.children;
    return !allowed || allowed.includes(node.type);
  });
  const index = parent.children!.indexOf(node);
  const local = { nodeId: node.id, sceneId };
  const move = (index: number) =>
    perform({ type: "moveNode", parentId: parent.id, ...local, index });
  return (
    <details>
      <summary>层级和顺序</summary>
      <label className="gs-field">
        父组件
        <select
          disabled={snap.readOnly}
          value={parent.id}
          onChange={(e) =>
            perform({ type: "moveNode", parentId: e.target.value, ...local })
          }
        >
          {choices.map((n) => (
            <option key={n.id} value={n.id}>
              {n.name}
            </option>
          ))}
        </select>
      </label>
      <div className="gs-button-row">
        <button
          disabled={snap.readOnly || index === 0}
          onClick={() => move(index - 1)}
        >
          <ArrowUp />
          上移
        </button>
        <button
          disabled={snap.readOnly || index === parent.children!.length - 1}
          onClick={() => move(index + 1)}
        >
          <ArrowDown />
          下移
        </button>
        <button
          disabled={snap.readOnly}
          onClick={() =>
            perform({
              type: "copySubtree",
              ...local,
              parentId: parent.id,
              index: index + 1,
            })
          }
        >
          <Copy />
          复制
        </button>
        <button
          disabled={snap.readOnly}
          className="gs-danger"
          onClick={() =>
            perform({ type: "removeNode", ...local }, undefined, true)
          }
        >
          <Trash2 />
          删除组件
        </button>
      </div>
      <small>复制包含子组件及所属规则。删除前可以检查影响。</small>
    </details>
  );
}
function extraSpec(k: string, value: Value): FieldSpec {
  const kind =
    typeof value === "number"
      ? "number"
      : typeof value === "boolean"
        ? "boolean"
        : typeof value === "string"
          ? "string"
          : isObject(value) && value.ref === "node"
            ? "node"
            : isObject(value) && value.ref === "asset"
              ? "asset"
              : "object";
  return { kind, label: k };
}
function Properties({
  ctx,
  node,
  prototype,
}: {
  ctx: InspectorProps;
  node: Node;
  prototype: boolean;
}) {
  const { snap, scene } = ctx;
  const local = { sceneId: scene.id, nodeId: node.id };
  const set = (key: string, value: Value): EditCommand =>
    prototype
      ? {
          type: "updatePrototype",
          id: node.id,
          changes: { props: { ...node.props, [key]: value } },
        }
      : { type: "setProperty", ...local, key, value };
  const remove = (key: string): EditCommand => {
    if (prototype) {
      const props = { ...node.props };
      delete props[key];
      return { type: "updatePrototype", id: node.id, changes: { props } };
    }
    if (key === "startRoute") {
      const route = node.props?.startRoute;
      const origin =
        isObject(route) &&
        byId(nodes(scene.root), String(route.id))?.children?.[0];
      if (origin)
        return {
          type: "batch",
          commands: [
            { type: "unbindProperty", ...local, key },
            ...["x", "y"].map((axis) => ({
              type: "setProperty" as const,
              ...local,
              key: axis,
              value: origin.props?.[axis] ?? 0,
            })),
          ],
        };
    }
    return { type: "unbindProperty", ...local, key };
  };
  const fields =
    snap
      .describe()
      .definitions.find((d) => d.kind === "component" && d.type === node.type)
      ?.fields ?? {};
  const keys = [
    ...new Set([...Object.keys(node.props ?? {}), ...Object.keys(fields)]),
  ];
  const assigned = keys.filter(
    (k) => node.props?.[k] !== undefined || fields[k]?.required,
  );
  const optional = keys.filter(
    (k) =>
      !assigned.includes(k) &&
      !(node.props?.startRoute && ["x", "y"].includes(k)) &&
      !(prototype && fields[k]?.kind === "node"),
  );
  const control = (k: string) => {
    const spec = fields[k] ?? extraSpec(k, node.props![k]);
    return (
      <ValueControl
        key={k}
        ctx={ctx}
        group={node.id + ".props." + k}
        name={spec.label}
        value={node.props?.[k]}
        node={node}
        spec={spec}
        global={prototype}
        set={(v) => set(k, v)}
        remove={
          spec.required ||
          (!prototype &&
            ["x", "y"].includes(k) &&
            node.type.startsWith("grid."))
            ? undefined
            : remove(k)
        }
        shortcut={
          prototype ? undefined : { kind: "prop", nodeId: node.id, key: k }
        }
      />
    );
  };
  return (
    <>
      {assigned.map(control)}
      {optional.length > 0 && (
        <details>
          <summary>更多配置 · {optional.length}</summary>
          {optional.map(control)}
        </details>
      )}
    </>
  );
}
function Initials({
  ctx,
  node,
  prototype,
  addDef,
}: {
  ctx: InspectorProps;
  node: Node;
  prototype: boolean;
  addDef: () => void;
}) {
  const { scene, snap, perform } = ctx;
  const local = { sceneId: scene.id, nodeId: node.id };
  const defs = [
    ...(prototype ? [] : scene.attributes),
    ...snap.game.attributes,
  ];
  const initial = node.initial ?? {};
  const available = defs.filter((d) => !Object.hasOwn(initial, d.id));
  const set = (id: string, value: Value): EditCommand =>
    prototype
      ? {
          type: "updatePrototype",
          id: node.id,
          changes: { initial: { ...initial, [id]: value } },
        }
      : { type: "setInitial", ...local, attributeId: id, value };
  const remove = (id: string): EditCommand => {
    const next = { ...initial };
    delete next[id];
    return prototype
      ? { type: "updatePrototype", id: node.id, changes: { initial: next } }
      : { type: "removeInitial", ...local, attributeId: id };
  };
  return (
    <details open={Object.keys(initial).length > 0}>
      <summary>初始属性 · {Object.keys(initial).length}</summary>
      {Object.entries(initial).map(([id, v]) => {
        const def = byId(defs, id);
        return (
          <ValueControl
            key={id}
            ctx={ctx}
            group={node.id + ".initial." + id}
            global={prototype}
            name={def?.label ?? id}
            value={v}
            def={def}
            set={(value) => set(id, value)}
            remove={remove(id)}
            shortcut={
              prototype
                ? undefined
                : { kind: "initial", nodeId: node.id, attributeId: id }
            }
          />
        );
      })}
      {!!available.length && (
        <select
          aria-label="添加初始属性"
          disabled={snap.readOnly}
          value=""
          onChange={(e) => {
            const d = byId(available, e.target.value)!;
            perform(set(d.id, defaultValue(d)));
          }}
        >
          <option value="" disabled>
            添加初始属性
          </option>
          {available.map((d) => (
            <option value={d.id} key={d.id}>
              {d.label}
            </option>
          ))}
        </select>
      )}
      <button onClick={addDef} disabled={snap.readOnly}>
        <Plus />
        新建属性定义
      </button>
    </details>
  );
}
export function NodeInspector({
  ctx,
  node,
  addRule,
  library,
  addDef,
}: {
  ctx: InspectorProps;
  node: Node | Prototype;
  addRule: () => void;
  library: () => void;
  addDef: () => void;
}) {
  const { snap, scene, host, perform } = ctx;
  const prototype = "rules" in node;
  const rules = prototype
    ? node.rules
    : scene.rules.filter((r) => r.ownerId === node.id);
  const owner = prototype ? { prototypeId: node.id } : { sceneId: scene.id };
  const disabled = snap.readOnly;
  return (
    <>
      <Input
        host={host}
        name="名称"
        value={node.name}
        group="node-name"
        disabled={disabled}
        submit={(v) =>
          host.submit(
            host.read().stamp,
            prototype
              ? {
                  type: "updatePrototype",
                  id: node.id,
                  changes: { name: String(v) },
                }
              : {
                  type: "renameNode",
                  nodeId: node.id,
                  sceneId: scene.id,
                  name: String(v),
                },
            "node-name",
          )
        }
      />
      {prototype ? (
        <p>这里的修改会影响各场景中新生成的同类实例。</p>
      ) : (
        <AddChildren ctx={ctx} parent={node} />
      )}
      <div className="gs-button-row">
        {!prototype && (
          <button disabled={disabled} onClick={library}>
            <BookOpen />
            从规则库添加
          </button>
        )}
        <button disabled={disabled} onClick={addRule}>
          <Plus />
          自定义规则
        </button>
      </div>
      {rules.length > 0 && (
        <details open={rules.length <= 4}>
          <summary>所属规则 · {rules.length}</summary>
          {rules.map((r) => (
            <button
              className="gs-ref"
              key={r.id}
              onClick={() => host.focus({ kind: "rule", ...owner, id: r.id })}
            >
              {labelRule(snap, r)}
              <small>{r.id}</small>
            </button>
          ))}
        </details>
      )}
      {!prototype && node.type === "graph.choice" && !rules.length && (
        <p>选项还没有操作。可从规则库添加「点击选项跳转」。</p>
      )}
      <Properties ctx={ctx} node={node} prototype={prototype} />
      <Initials ctx={ctx} node={node} prototype={prototype} addDef={addDef} />
      {prototype ? (
        <button
          className="gs-danger"
          disabled={disabled}
          onClick={() =>
            perform({ type: "removePrototype", id: node.id }, undefined, true)
          }
        >
          删除原型
        </button>
      ) : (
        <Structure ctx={ctx} node={node} />
      )}
    </>
  );
}
