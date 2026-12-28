import { useState } from "react";
import { Link2, Unlink, Plus, Minus, PanelRightOpen } from "lucide-react";
import {
  equal,
  isObject,
  type Attribute,
  type AuthorField,
  type Binding,
  type EditCommand,
  type FieldSpec,
  type Node,
  type Parameter,
  type Value,
} from "../../../editor/protocol";
import { FieldWidget } from "../shared/Widget";
import { Input, feedback } from "../shared/Input";
import { ReferenceField } from "../shared/ReferenceField";
import { resolve } from "../shared/fields";
import { fieldDefault, type InspectorProps } from "./tools";

export function Shortcut({
  ctx,
  binding,
  label,
  group = "常用设置",
}: {
  ctx: InspectorProps;
  binding: Binding;
  label: string;
  group?: string;
}) {
  const { snap, scene, perform } = ctx;
  const global =
    binding.kind === "globalInitial" ||
    (binding.kind === "param" && binding.scope === "game");
  const source = global ? snap.game : scene;
  const found = source.authoring?.fields?.find((f) => equal(f.target, binding));
  const sceneId = global ? undefined : scene.id;
  function toggle() {
    if (found) perform({ type: "removeAuthoringField", sceneId, id: found.id });
    else {
      const [id] = snap.planIds([{ kind: "field", sceneId, base: "field" }]);
      perform({
        type: "setAuthoringField",
        sceneId,
        field: { id, group, label, target: binding },
      });
    }
  }
  const name = (found ? "从简易编辑移除" : "在简易编辑显示") + label;
  return (
    <button
      className="gs-icon"
      aria-label={name}
      title={name}
      aria-pressed={!!found}
      disabled={snap.readOnly}
      onClick={toggle}
    >
      <PanelRightOpen />
    </button>
  );
}
type Props = {
  ctx: InspectorProps;
  name: string;
  group: string;
  value?: Value;
  node?: Node;
  def?: Attribute;
  spec?: FieldSpec;
  set: (v: Value) => EditCommand;
  remove?: EditCommand;
  shortcut?: Binding;
  global?: boolean;
};
function matches(p: Parameter, def?: Attribute, spec?: FieldSpec) {
  const type = def?.type ?? spec?.kind;
  return (
    type === p.type ||
    (type === "number" && p.type === "integer") ||
    (type === "string" && p.type === "enum")
  );
}
export function ValueControl({
  ctx,
  name,
  group,
  def,
  value,
  spec,
  set,
  remove,
  node,
  shortcut,
  global = false,
}: Props) {
  const { snap, host, perform, scene } = ctx;
  const [bind, open] = useState(false);
  const [err, notify] = useState("");
  const linked = isObject(value) && value.ref === "param" ? value : undefined;
  const resolved =
    value === undefined ? undefined : resolve(value, snap.game, scene);
  const reference = spec?.kind === "node" || spec?.kind === "asset";
  const options = [
    ...snap.game.parameters.map((p) => ({ p, scope: "game" })),
    ...(global ? [] : scene.parameters.map((p) => ({ p, scope: "scene" }))),
  ].filter(({ p }) => matches(p, def, spec));
  const submit = (v: Value) => host.submit(host.read().stamp, set(v), group);
  const disabled = snap.readOnly;
  function bindTo(index: number) {
    const { scope, p } = options[index];
    const problem = feedback(submit({ ref: "param", scope, id: p.id }));
    notify(problem);
    if (!problem) open(false);
  }
  const attr: Attribute | undefined =
    def ??
    (spec &&
    ["string", "enum", "boolean", "number", "integer"].includes(spec.kind)
      ? { ...spec, id: group, type: spec.kind as Attribute["type"] }
      : undefined);
  let control;
  if (linked) {
    const target = {
      kind: "param" as const,
      id: String(linked.id),
      ...(linked.scope === "scene" ? { sceneId: scene.id } : {}),
    };
    control = (
      <div className="gs-field">
        <span>{name}</span>
        <button className="gs-linked" onClick={() => host.focus(target)}>
          <Link2 />
          {String(resolved ?? "引用失效")} ·{" "}
          {options.find((o) => o.scope === linked.scope && o.p.id === linked.id)
            ?.p.label ?? target.id}
        </button>
      </div>
    );
  } else if (reference && node)
    control = (
      <ReferenceField
        snap={snap}
        spec={spec}
        source={node}
        name={name}
        value={value}
        submit={submit}
      />
    );
  else if (value === undefined)
    control = (
      <button
        disabled={disabled}
        onClick={() => perform(set(fieldDefault(spec!)))}
      >
        <Plus />
        {name}
      </button>
    );
  else if (isObject(value) || Array.isArray(value))
    control = (
      <div className="gs-field">
        <span>{name}</span>
        <pre>{JSON.stringify(value, null, 2)}</pre>
      </div>
    );
  else
    control = (
      <Input
        group={group}
        name={name}
        value={value}
        def={attr}
        host={host}
        disabled={disabled}
        multiline={
          typeof value === "string" &&
          (value.length > 32 || group.endsWith(".body"))
        }
        submit={submit}
      />
    );
  if (value !== undefined && spec)
    control = (
      <FieldWidget
        type={spec.kind === "node" ? "nodeRef" : spec.kind}
        label={name}
        value={value}
        set={submit}
        snapshot={snap}
        host={host}
        target={snap.target}
      >
        {control}
      </FieldWidget>
    );
  return (
    <div className="gs-value">
      <div className="gs-value-line">
        {control}
        <div className="gs-value-tools">
          {linked && resolved !== undefined && (
            <button
              className="gs-icon"
              disabled={disabled}
              title="解除引用并保留当前值"
              aria-label={"解除" + name + "的绑定"}
              onClick={() => perform(set(resolved))}
            >
              <Unlink />
            </button>
          )}
          {!reference && options.length > 0 && (
            <button
              className="gs-icon"
              title="绑定共享参数"
              aria-pressed={bind}
              aria-label={"绑定" + name}
              disabled={disabled}
              onClick={() => open(!bind)}
            >
              <Link2 />
            </button>
          )}
          {shortcut && value !== undefined && (
            <Shortcut ctx={ctx} binding={shortcut} label={name} />
          )}
          {remove && value !== undefined && (
            <button
              className="gs-icon"
              disabled={disabled}
              aria-label={"移除" + name}
              title={"移除" + name}
              onClick={() => perform(remove)}
            >
              <Minus />
            </button>
          )}
        </div>
      </div>
      {bind && (
        <select
          aria-label={"选择" + name + "的参数"}
          value=""
          onChange={(e) => bindTo(Number(e.target.value))}
        >
          <option disabled value="">
            请选择共享参数
          </option>
          {options.map(({ p, scope }, i) => (
            <option key={i} value={i}>
              {scope === "game" ? "整局" : "本关"} · {p.label}（
              {String(p.value)}）
            </option>
          ))}
        </select>
      )}
      {err && <small role="alert">{err}</small>}
    </div>
  );
}

export function FieldInspector({
  ctx,
  field,
}: {
  ctx: InspectorProps;
  field: AuthorField;
}) {
  const { host, snap, perform } = ctx;
  const { sceneId } = snap.target;
  return (
    <>
      <Input
        host={host}
        name="显示名称"
        value={field.label}
        group="field-name"
        disabled={snap.readOnly}
        submit={(label) =>
          host.submit(host.read().stamp, {
            type: "setAuthoringField",
            sceneId,
            field: { ...field, label: String(label) },
          })
        }
      />
      <Input
        host={host}
        name="分组名称"
        value={field.group ?? ""}
        group="field-group"
        disabled={snap.readOnly}
        submit={(group) =>
          host.submit(host.read().stamp, {
            type: "setAuthoringField",
            sceneId,
            field: { ...field, group: String(group) },
          })
        }
      />
      <Input
        host={host}
        name="填写说明"
        value={field.help ?? ""}
        group="field-help"
        disabled={snap.readOnly}
        submit={(help) =>
          host.submit(host.read().stamp, {
            type: "setAuthoringField",
            sceneId,
            field: { ...field, help: String(help) },
          })
        }
      />
      <button
        disabled={snap.readOnly}
        onClick={() =>
          perform({ type: "removeAuthoringField", sceneId, id: field.id })
        }
      >
        从简易编辑移除
      </button>
    </>
  );
}
