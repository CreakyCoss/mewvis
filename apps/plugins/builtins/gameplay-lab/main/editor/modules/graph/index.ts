import {
  ensure,
  referenceId,
  type Definition,
  type LogicModule,
  type WriteContext,
  type CheckContext,
} from "../../extension";
import type { Entity, Value, FieldSpec } from "../../protocol";
function select(c: WriteContext, flow: Entity, ref: Value) {
  const passage = c.entity(ref);
  ensure(
    flow.type === "graph.flow" &&
      passage.type === "graph.passage" &&
      passage.parent === flow.id,
    "段落必须属于当前流程",
  );
  const sequence = Number(flow.state.sequence ?? 0) + 1;
  c.state(flow, { current: passage.id, sequence });
  c.emit("graph.entered", { flow: flow.id }, flow, passage, sequence);
}
function checkLink(c: CheckContext) {
  const entry = c.node.type === "graph.flow",
    key = entry ? "entry" : "target",
    ref = c.fields[key];
  if (!ref) return;
  const passage = c.find(referenceId(ref, "node"));
  const flow = entry ? c.node : c.parent && c.parentOf(c.parent.id);
  if (passage && c.parentOf(passage.id) !== flow)
    c.issue("TARGET_TYPE_MISMATCH", "请选择同一个流程的段落", key);
}
const target: FieldSpec = {
  kind: "node",
  label: "目标段落",
  targetTypes: ["graph.passage"],
  required: true,
};
const flowField: FieldSpec = {
  kind: "node",
  label: "流程",
  targetTypes: ["graph.flow"],
  required: true,
};
const definitions: Definition[] = [
  {
    kind: "capability",
    type: "graph.current",
    label: "当前段落",
    access: "read",
  },
  {
    kind: "component",
    type: "graph.flow",
    label: "流程",
    creation: "fixed",
    parents: ["core.root", "core.container"],
    children: ["graph.passage"],
    fields: {
      entry: { ...target, label: "入口段落" },
      image: { label: "背景图", kind: "asset" },
    },
    provides: ["graph.current"],
    readCapability: {
      "graph.current": (_, e) => ({ current: e.state.current }),
    },
    validate: checkLink,
    initialize: (c) => select(c, c.entity(), c.entity().props.entry),
  },
  {
    kind: "component",
    type: "graph.passage",
    label: "段落",
    creation: "fixed",
    parents: ["graph.flow"],
    children: ["graph.choice"],
    fields: {
      body: { label: "正文", kind: "string" },
      image: { label: "插图", kind: "asset" },
    },
    active: (c) => c.find(c.entity().parent!).state.current === c.entity().id,
  },
  {
    kind: "component",
    type: "graph.choice",
    label: "选项",
    creation: "fixed",
    parents: ["graph.passage"],
    children: [],
    fields: { target, caption: { kind: "string", label: "选项文字" } },
    validate: checkLink,
    active: (c) => {
      const passage = c.find(c.entity().parent!);
      return c.find(passage.parent!).state.current === passage.id;
    },
  },
  {
    kind: "event",
    type: "graph.entered",
    label: "进入段落",
    domain: "scene",
    fields: {
      scope: {
        kind: "enum",
        label: "监听范围",
        choices: ["target", "actor", "all"],
      },
    },
  },
  {
    kind: "condition",
    type: "graph.isCurrent",
    label: "当前段落是",
    domain: "scene",
    fields: { graph: flowField, target },
    check: (c, a) =>
      c.entity(a.graph).state.current === c.entity(c.read(a.target)).id,
  },
  {
    kind: "action",
    type: "graph.select",
    label: "跳转段落",
    domain: "scene",
    fields: { graph: flowField, target },
    execute: (c, a) => select(c, c.entity(a.graph), c.read(a.target)),
  },
];
export const graph: LogicModule = {
  id: "graph",
  major: 1,
  requires: { core: 1 },
  definitions,
};
