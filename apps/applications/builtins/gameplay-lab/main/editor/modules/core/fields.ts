import type { FieldSpec, Value } from "../../protocol";
const expression = (
  label: string,
  value?: Value,
  required = true,
): FieldSpec => ({ kind: "expression", label, required, default: value });
const choice = (
  label: string,
  choices: string[],
  required = false,
): FieldSpec => ({ kind: "enum", label, choices, required });
const subject: FieldSpec = { kind: "subject", label: "对象", default: "self" };
const target: FieldSpec = {
  kind: "variable",
  label: "写入目标",
  required: true,
};
const prototype: FieldSpec = {
  kind: "prototype",
  label: "原型",
  required: true,
};
const scope = choice("作用域", ["scene", "game"], true);
const key: FieldSpec = {
  kind: "string",
  label: "任务标识",
  default: "timer",
  required: true,
};
const name: FieldSpec = {
  kind: "string",
  label: "信号名",
  default: "signal",
  required: true,
};
const node = (label: string): FieldSpec => ({
  label,
  kind: "node",
  required: true,
});
const overflow = choice("超出范围", ["clamp", "reject"]);
export const fields: Record<string, Record<string, FieldSpec>> = {
  command: {
    label: expression("按钮文字", "操作", false),
    disabledReason: expression("禁用提示", "当前不可用", false),
  },
  sceneEntered: { mode: choice("进入方式", ["reset", "resume"]) },
  batch: { name },
  timer: { scope, key },
  signal: { name, scope: choice("来源", ["all", "actor"]) },
  compare: {
    left: expression("左值", 0),
    op: choice("比较方式", ["eq", "ne", "lt", "lte", "gt", "gte", "neq"], true),
    right: expression("右值", 1),
  },
  isPrototype: { subject, prototype },
  hasAttribute: {
    attribute: { kind: "variable", label: "属性", required: true },
  },
  value: { value: expression("排序值", 0) },
  add: { target, delta: expression("增减量", 1), overflow },
  set: { target, value: expression("设置为", 0), overflow },
  randomInt: {
    target,
    min: expression("最小值", 1),
    max: expression("最大值", 6),
  },
  report: { message: expression("消息正文", "操作完成") },
  emit: { name, scope: choice("作用域", ["scene", "game"]) },
  emitBatch: { name },
  schedule: {
    scope,
    subject,
    key,
    trigger: {
      kind: "object",
      label: "触发方式",
      default: { type: "ticks", after: 1 },
      required: true,
    },
    times: expression("触发次数", 1),
    policy: choice("同名任务", ["replace", "keep"], true),
  },
  cancel: { scope, subject, key },
  spawn: {
    prototype,
    parent: node("生成位置"),
    initial: { kind: "object", label: "初值" },
    props: { kind: "object", label: "配置" },
  },
  transfer: { subject, from: node("来源容器"), to: node("目标容器") },
  destroy: { subject, reason: { kind: "string", label: "销毁原因" } },
  each: {
    actions: {
      kind: "object",
      label: "对每个目标执行",
      required: true,
      default: [{ type: "core.report", args: { message: "处理目标" } }],
    },
  },
  enterScene: {
    scene: { kind: "scene", label: "目标场景", required: true },
    mode: choice("进入方式", ["reset", "resume"]),
  },
  finish: {
    outcome: {
      kind: "string",
      label: "结果",
      default: "success",
      required: true,
    },
    message: expression("结局说明", "挑战成功", false),
  },
};
