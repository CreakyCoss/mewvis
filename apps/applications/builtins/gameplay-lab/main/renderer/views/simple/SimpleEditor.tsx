import { useSyncExternalStore } from "react";
import { ChevronRight, SlidersHorizontal } from "lucide-react";
import { byId, isObject, nodes, type Scalar } from "../../../editor/protocol";
import type { EditorProps, EditHost, EditSnapshot } from "../../contracts";
import type { ViewRegistry } from "../../registry";
import { readField, type Field } from "../shared/fields";
import { FieldWidget, EditingViews } from "../shared/Widget";
import { Input, InputScope } from "../shared/Input";
import { ReferenceField } from "../shared/ReferenceField";
import { SceneCanvas } from "../shared/SceneCanvas";

function linkedSource(snap: EditSnapshot, field: Field): Field {
  const value = field.value;
  if (!isObject(value) || value.ref !== "param") return field;
  const scope = value.scope === "game" ? "game" : "scene";
  const scene = byId(snap.game.scenes, snap.sceneId)!;
  const source = readField(snap.game, scene, {
    id: field.id,
    label: field.label,
    target: { kind: "param", scope, id: String(value.id) },
  });
  if (!source.def) return source;
  const count = snap
    .references(source.target)
    .uses.filter((r) => r.kind !== "authoring").length;
  return {
    ...field,
    ...source,
    group: field.group,
    help: [
      field.help,
      "共享参数「" + source.def.label + "」· " + count + " 处使用",
    ]
      .filter(Boolean)
      .join(" · "),
  };
}
function Control({
  field,
  host,
  snap,
}: {
  field: Field;
  host: EditHost;
  snap: EditSnapshot;
}) {
  const { command, target, value } = field;
  const open = () => host.reveal("advanced", target);
  if (!command || value === undefined)
    return <button onClick={open}>{field.label} · 定位失效绑定</button>;
  if (
    isObject(value) &&
    target.kind === "node" &&
    (value.ref === "node" || value.ref === "asset")
  ) {
    const source = byId(
      nodes(byId(snap.game.scenes, snap.sceneId)!.root),
      target.id,
    )!;
    const spec = snap
      .describe()
      .definitions.find((d) => d.kind === "component" && d.type === source.type)
      ?.fields?.[field.key ?? ""];
    return (
      <div className="gs-quick-field">
        <ReferenceField
          snap={snap}
          source={source}
          name={field.label}
          spec={spec}
          value={value}
          submit={(v) => host.submit(host.read().stamp, command(v))}
        />
        <button
          className="gs-icon"
          aria-label={"编辑" + field.label}
          onClick={open}
        >
          <ChevronRight />
        </button>
      </div>
    );
  }
  if (isObject(value) || Array.isArray(value)) {
    const linked = isObject(value) && value.ref === "param" ? value : undefined;
    return (
      <button
        onClick={() =>
          host.reveal(
            "advanced",
            linked
              ? {
                  kind: "param",
                  id: String(linked.id),
                  ...(linked.scope === "scene"
                    ? { sceneId: snap.sceneId }
                    : {}),
                }
              : target,
          )
        }
      >
        {field.label} · {linked ? "编辑共享参数" : "高级设置"}
      </button>
    );
  }
  return (
    <div className="gs-quick-field">
      <Input
        host={host}
        group={field.id}
        name={field.label}
        def={field.def}
        disabled={snap.readOnly}
        help={field.help}
        multiline={
          typeof value === "string" &&
          (value.length > 32 || field.key === "body")
        }
        value={value as Scalar}
        submit={(v) => host.submit(host.read().stamp, command(v), field.id)}
      />
      <button
        className="gs-icon"
        aria-label={"查看" + field.label + "的引用"}
        title="在高级编辑中查看引用"
        onClick={open}
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
export function SimpleEditor({
  host,
  activate,
  registry,
}: EditorProps & { registry: ViewRegistry }) {
  const snap = useSyncExternalStore(host.subscribe, host.read, host.read);
  const scene = byId(snap.game.scenes, snap.sceneId)!;
  const fields = [
    ...(snap.game.authoring?.fields?.map((f) => ({
      ...readField(snap.game, scene, f, true),
      id: "game:" + f.id,
    })) ?? []),
    ...(scene.authoring?.fields?.map((f) => ({
      ...readField(snap.game, scene, f),
      id: scene.id + ":" + f.id,
    })) ?? []),
  ];
  const selected =
    snap.target.kind === "node"
      ? byId(nodes(scene.root), snap.target.id)
      : undefined;
  const controls = fields.map((f) => linkedSource(snap, f));
  const groups = [...new Set(controls.map((f) => f.group ?? "常用设置"))];
  return (
    <InputScope activate={activate}>
      <EditingViews.Provider value={registry}>
        <div className="gs-renderer gs-simple" key={scene.id}>
          <SceneCanvas host={host} snapshot={snap} registry={registry} />
          <aside className="gs-inspector">
            {selected && (
              <section className="gs-quick-selection" key={selected.id}>
                <div className="gs-between">
                  <strong>{selected.name}</strong>
                  <button onClick={() => host.reveal("advanced", snap.target)}>
                    查看属性和规则
                    <ChevronRight size={15} />
                  </button>
                </div>
                <p>
                  已选中 ·{" "}
                  {snap.inspect(snap.target).definition?.label ?? selected.type}
                </p>
              </section>
            )}
            <h2>
              <SlidersHorizontal size={17} />
              玩法设置
            </h2>
            {groups.map((group, i) => (
              <details key={group} open={i === 0}>
                <summary>{group}</summary>
                {controls
                  .filter((f) => (f.group ?? "常用设置") === group)
                  .map((f, i) => {
                    const control = (
                      <Control
                        key={f.id + i}
                        field={f}
                        host={host}
                        snap={snap}
                      />
                    );
                    const cmd = f.command;
                    if (f.value === undefined || !cmd) return control;
                    const type =
                      f.def?.type ??
                      (isObject(f.value) && f.value.ref === "node"
                        ? "nodeRef"
                        : typeof f.value);
                    return (
                      <FieldWidget
                        key={f.id + i}
                        type={type}
                        label={f.label}
                        value={f.value}
                        target={f.target}
                        set={(v) => host.submit(snap.stamp, cmd(v))}
                        snapshot={snap}
                        host={host}
                      >
                        {control}
                      </FieldWidget>
                    );
                  })}
              </details>
            ))}
            {!fields.length && (
              <p>这一关尚未设置常用字段。可在高级编辑中添加参数或修改规则。</p>
            )}
            <button
              className="gs-wide"
              onClick={() => host.reveal("advanced", snap.target)}
            >
              打开高级编辑
            </button>
          </aside>
        </div>
      </EditingViews.Provider>
    </InputScope>
  );
}
