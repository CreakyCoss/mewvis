import { useState } from "react";
import {
  isObject,
  type Attribute,
  type EditCommand,
  type Global,
  type Parameter,
  type Scalar,
} from "../../../editor/protocol";
import { feedback } from "../shared/Input";
import type { InspectorProps } from "./tools";
import { Sheet } from "./Sheet";

export type DefKind = "param" | "attribute" | "global" | "prototype";
const names = {
  param: "共享参数",
  attribute: "对象属性",
  global: "全局变量",
  prototype: "实例原型",
};
const types = {
  integer: "整数",
  number: "数值",
  boolean: "布尔值",
  string: "文字",
  enum: "枚举",
};
export function DefinitionSheet({
  host,
  snap,
  scene,
  kind,
  close,
  current,
}: InspectorProps & {
  kind: DefKind;
  close: () => void;
  current?: Attribute | Global | Parameter;
}) {
  const [local, setLocal] = useState(
    kind !== "global" &&
      kind !== "prototype" &&
      (current ? !!snap.target.sceneId : snap.target.kind !== "game"),
  );
  const sceneId = local ? scene.id : undefined,
    scope = local ? "scene" : "game";
  const [id] = snap.planIds([{ kind, base: kind, sceneId }]);
  const [label, name] = useState(current?.label ?? "");
  const [type, choose] = useState<Attribute["type"]>(
    current?.type ?? "integer",
  );
  const initial =
    current &&
    ("value" in current
      ? current.value
      : "initial" in current
        ? current.initial
        : undefined);
  const [value, setValue] = useState(
    isObject(initial) ? "" : String(initial ?? 0),
  );
  const [min, lower] = useState(String(current?.min ?? "")),
    [max, upper] = useState(String(current?.max ?? ""));
  const [choices, change] = useState(current?.choices?.join("，") ?? "");
  const components = snap
    .describe()
    .definitions.filter(
      (d) => d.kind === "component" && d.creation && d.creation !== "fixed",
    );
  const [component, pick] = useState(components[0]?.type ?? "");
  const [error, notify] = useState("");
  const numeric = type === "integer" || type === "number";
  const options = [
    ...new Set(
      choices
        .split(/[,，]/)
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  ];
  const title = (current ? "编辑" : "新增") + names[kind];
  function commit() {
    const def: Attribute = { id: current?.id ?? id, label: label.trim(), type };
    if (!def.label) return notify("请填写名称。");
    let command: EditCommand;
    if (kind === "prototype") {
      if (!component) return notify("没有可实例化的组件。");
      command = {
        type: "insertPrototype",
        prototype: {
          id,
          type: component,
          name: def.label,
          rules: [],
          ...(component === "grid.actor" ? { props: { x: 0, y: 0 } } : {}),
        },
      };
    } else {
      if (type === "enum") {
        if (!options.length) return notify("请填写至少一个选项。");
        def.choices = options;
      }
      if (numeric) {
        if (min.trim()) def.min = Number(min);
        else if (current) def.min = undefined;
        if (max.trim()) def.max = Number(max);
        else if (current) def.max = undefined;
        if (!Number.isFinite(def.min ?? 0) || !Number.isFinite(def.max ?? 0))
          return notify("请填写有效的上下限。");
        if ((def.min ?? -Infinity) > (def.max ?? Infinity))
          return notify("最小值不能超过最大值。");
        if (
          kind !== "attribute" &&
          !isObject(initial) &&
          (!value.trim() || !Number.isFinite(Number(value)))
        )
          return notify("请填写有效的数值。");
      }
      const scalar: Scalar =
        type === "boolean"
          ? value === "true"
          : numeric
            ? Number(value)
            : type === "enum" && !options.includes(value)
              ? options[0]
              : value;
      if (kind === "param")
        command = current
          ? {
              type: "updateParameter",
              scope,
              id: current.id,
              sceneId,
              changes: { ...def, value: scalar },
            }
          : {
              type: "insertParameter",
              sceneId,
              parameter: { ...def, value: scalar },
            };
      else if (kind === "global") {
        const global = {
          ...def,
          initial: isObject(initial) ? initial : scalar,
        };
        command = current
          ? { type: "updateGlobal", id: current.id, changes: global }
          : { type: "insertGlobal", global };
      } else
        command = current
          ? {
              type: "updateAttribute",
              scope,
              id: current.id,
              sceneId,
              changes: def,
            }
          : { type: "insertAttribute", sceneId, attribute: def };
    }
    const result = host.submit(snap.stamp, command);
    if (result.status === "accepted" || result.status === "unchanged") {
      close();
      host.focus({ kind, id: def.id, ...(sceneId ? { sceneId } : {}) });
    } else notify(feedback(result));
  }
  return (
    <Sheet title={title} close={close}>
      <label className="gs-field">
        <span>名称</span>
        <input autoFocus value={label} onChange={(e) => name(e.target.value)} />
      </label>
      {kind !== "global" && kind !== "prototype" && (
        <label className="gs-field">
          <span>作用域</span>
          <select
            value={scope}
            disabled={!!current}
            onChange={(e) => setLocal(e.target.value === "scene")}
          >
            <option value="scene">当前场景 · {scene.name}</option>
            <option value="game">整个游戏</option>
          </select>
        </label>
      )}
      {kind === "prototype" ? (
        <label className="gs-field">
          组件类型
          <select value={component} onChange={(e) => pick(e.target.value)}>
            {components.map((c) => (
              <option key={c.type} value={c.type}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <>
          <label className="gs-field">
            数值类型
            <select
              value={type}
              disabled={!!current}
              onChange={(e) => {
                const t = e.target.value as Attribute["type"];
                choose(t);
                setValue(t === "boolean" ? "false" : t === "string" ? "" : "0");
              }}
            >
              {Object.entries(types).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          {numeric && (
            <div className="gs-pair">
              <label className="gs-field">
                最小值
                <input
                  inputMode="decimal"
                  placeholder="无限制"
                  value={min}
                  onChange={(e) => lower(e.target.value)}
                />
              </label>
              <label className="gs-field">
                最大值
                <input
                  inputMode="decimal"
                  placeholder="无限制"
                  value={max}
                  onChange={(e) => upper(e.target.value)}
                />
              </label>
            </div>
          )}
          {type === "enum" && (
            <label className="gs-field">
              选项（逗号分隔）
              <input value={choices} onChange={(e) => change(e.target.value)} />
            </label>
          )}
          {kind !== "attribute" && !isObject(initial) && (
            <label className="gs-field">
              {kind === "param" ? "参数值" : "初始值"}
              {type === "boolean" ? (
                <input
                  type="checkbox"
                  checked={value === "true"}
                  onChange={(e) => setValue(String(e.target.checked))}
                />
              ) : type === "enum" ? (
                <select
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                >
                  {options.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              ) : (
                <input
                  inputMode={numeric ? "decimal" : "text"}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
              )}
            </label>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <footer>
        <button onClick={close}>取消</button>
        <button className="gs-primary" onClick={commit}>
          {current ? "应用修改" : "添加"}
        </button>
      </footer>
    </Sheet>
  );
}
