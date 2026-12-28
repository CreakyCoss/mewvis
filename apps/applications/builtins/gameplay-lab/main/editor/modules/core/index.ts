import {
  compare,
  ensure,
  referenceId,
  type Definition,
  type LogicModule,
  type WriteContext,
} from "../../extension";
import { isObject, type Fields, type Part, type Value } from "../../protocol";
import { fields } from "./fields";
const both = { domain: "both" } as const;
const events = Object.entries({
  command: "玩家操作",
  sceneEntered: "进入场景",
  batch: "同时结算",
  settled: "结算检查",
  signal: "收到信号",
  timer: "定时任务",
});
const action = (
  name: string,
  label: string,
  execute: (ctx: WriteContext, args: Fields) => void,
  game = false,
): Definition => ({
  kind: "action",
  type: "core." + name,
  label,
  domain: game ? "both" : "scene",
  execute,
});
const definitions: Definition[] = [
  {
    kind: "capability",
    type: "core.ordered",
    label: "有序容器",
    access: "read",
  },
  {
    kind: "capability",
    type: "core.transferable",
    label: "可转移",
    access: "write",
  },
  {
    kind: "component",
    type: "core.root",
    label: "场景",
    creation: "fixed",
    provides: [],
  },
  {
    kind: "component",
    type: "core.container",
    label: "容器",
    creation: "fixed",
    provides: ["core.ordered"],
    fields: { capacity: { kind: "integer", label: "容量", min: 0 } },
    readCapability: {
      "core.ordered": (ctx, e) => ({ count: ctx.children(e).length }),
    },
  },
  {
    kind: "component",
    type: "core.item",
    label: "物品",
    creation: "instance",
    provides: ["core.transferable"],
    parents: ["core.container"],
    writeCapability: {
      "core.transferable": (ctx, e, a) =>
        ctx.transfer(e, ctx.entity(a.from), ctx.entity(a.to)),
    },
  },
  ...events.map(([id, label]): Definition => ({
    type: "core." + id,
    kind: "event",
    label,
    domain: ["signal", "timer"].includes(id) ? "both" : "scene",
  })),
  {
    kind: "condition",
    type: "core.compare",
    label: "比较",
    ...both,
    check: (c, a) => compare(c.read(a.left), a.op, c.read(a.right)),
  },
  {
    kind: "condition",
    type: "core.isPrototype",
    label: "属于原型",
    domain: "scene",
    check: (c, a) =>
      c.entity(a.subject).prototypeId === referenceId(a.prototype, "prototype"),
  },
  {
    kind: "condition",
    type: "core.hasAttribute",
    label: "拥有属性",
    domain: "scene",
    check: (c, a) => {
      const ref = a.attribute;
      ensure(isObject(ref) && ref.ref === "attr", "需要属性引用");
      return Object.hasOwn(c.entity(ref.of as Value).attrs, String(ref.id));
    },
  },
  {
    kind: "query",
    type: "core.value",
    label: "按数值",
    domain: "scene",
    query: (c, a) => c.number(a.value),
  },
  action(
    "add",
    "数值增减",
    (c, a) =>
      c.write(a.target, c.number(a.delta), {
        add: true,
        clamp: a.overflow === "clamp" || a.clamp === true,
      }),
    true,
  ),
  action(
    "set",
    "设置值",
    (c, a) =>
      c.write(a.target, c.read(a.value), {
        clamp: a.overflow === "clamp" || a.clamp === true,
      }),
    true,
  ),
  action(
    "randomInt",
    "随机整数",
    (c, a) => c.write(a.target, c.random(c.number(a.min), c.number(a.max))),
    true,
  ),
  action(
    "report",
    "显示消息",
    (c, a) => c.report(String(c.read(a.message))),
    true,
  ),
  action(
    "emit",
    "发出信号",
    (c, a) =>
      c.signal(
        String(c.read(a.name)),
        a.scope === "game" || c.event.domain === "game",
      ),
    true,
  ),
  action("schedule", "登记任务", (c, a) => c.schedule(a, false), true),
  action("cancel", "取消任务", (c, a) => c.schedule(a, true), true),
  action("spawn", "生成实例", (c, a) => c.spawn(a)),
  action("transfer", "转移物品", (c, a) =>
    c.invoke(c.entity(a.subject), "core.transferable", a),
  ),
  action("destroy", "销毁实例", (c, a) =>
    c.destroy(c.entity(a.subject), String(a.reason ?? "")),
  ),
  action("each", "依次执行", (c, a) => c.each(a.actions as Part[])),
  action("emitBatch", "同时结算", (c, a) =>
    c.emit("core.batch", { name: a.name }),
  ),
  action("enterScene", "切换场景", (c, a) =>
    c.enter(referenceId(c.read(a.scene), "scene"), a.mode === "resume"),
  ),
  action("finish", "结束游戏", (c, a) =>
    c.finish(String(a.outcome), String(c.read(a.message ?? ""))),
  ),
];
export const core: LogicModule = {
  id: "core",
  major: 1,
  requires: {},
  definitions: definitions.map((d) => ({
    ...d,
    fields: d.fields ?? fields[d.type.slice(5)],
  })),
};
