import {
  byId,
  nodes,
  isObject,
  equal,
  type EditCommand,
  type Node,
  type Rule,
} from "../../editor/protocol";
import type { EditSnapshot } from "../contracts";
import { advance, directions, landing, routes } from "./grid";

export const entries = [
  {
    id: "free-step",
    label: "四向自由移动",
    summary: "添加上、下、左、右四个操作，每次一格，不扣点。",
  },
  {
    id: "advance",
    label: "沿路线前进一步",
    summary: "沿所选路线前进一格，到终点停下。",
  },
  {
    id: "landing-fee",
    label: "落地扣费",
    summary: "到达本格的单位，指定属性减少 10。",
  },
  {
    id: "landing-reward",
    label: "落地奖励",
    summary: "到达本格的单位，指定属性增加 20。",
  },
  {
    id: "low-value",
    label: "低值补充",
    summary: "到达本格时，指定属性低于 50 则增加 20。",
  },
  {
    id: "choose",
    label: "点击选项跳转",
    summary: "添加一个命令，跳到选项当前指向的段落。",
  },
  {
    id: "ending",
    label: "到达后获胜",
    summary: "进入这个段落时以成功结束，可继续修改结局。",
  },
] as const;
export type EntryKey = (typeof entries)[number]["id"];
type EntryInput = { route?: string; attribute?: string };
type Existing = { existing: Rule[] };
export type LibraryPlan =
  | { state: "unavailable"; reason: string }
  | {
      state: "input";
      field: keyof EntryInput;
      label: string;
      choices: { id: string; label: string }[];
    }
  | (Existing & { state: "existing" })
  | (Existing & {
      state: "review" | "ready";
      command: EditCommand;
      rules: Rule[];
      detail: string;
    });
const off = (reason: string): LibraryPlan => ({ state: "unavailable", reason });
function sameRule({ id, ...rule }: Rule, candidate: Omit<Rule, "id">) {
  return equal(rule, candidate);
}
function hasAction(rule: Rule, ...types: string[]) {
  return rule.then.some(
    (p) => types.includes(p.type) || p.type === "core.each",
  );
}
export function planEntry(
  snap: EditSnapshot,
  key: EntryKey,
  input: EntryInput = {},
): LibraryPlan {
  const { game, sceneId, target } = snap;
  if (snap.readOnly) return off("只读项目");
  if (target.kind !== "node" || target.sceneId !== sceneId)
    return off("请先选中场景内的组件");
  const scene = byId(game.scenes, sceneId)!;
  const list = nodes(scene.root);
  const node = byId(list, target.id);
  if (!node) return off("没有找到所选组件");
  const ownerId = node.id;
  const parent = (n: Node) => list.find((p) => p.children?.includes(n));
  const existing = scene.rules.filter((r) => r.ownerId === ownerId);
  let batch: Omit<Rule, "id">[] = [];
  let conflicts: Rule[] = [];
  let detail = "";
  if (key === "free-step" || key === "advance") {
    const def = snap.inspect(target).definition;
    if (!def?.provides?.includes("grid.movable"))
      return off("请选择有移动能力的单位");
    const map = parent(node);
    if (map?.type !== "grid.map") return off("单位不在地图内");
    if (key === "free-step") batch = directions(ownerId);
    else {
      const valid = routes({ game, scene, node, map });
      if (!valid.length)
        return off("需要同一地图内至少两个格子的路线，且起点可确定");
      const route = input.route
        ? byId(valid, input.route)
        : valid.length === 1
          ? valid[0]
          : undefined;
      if (!route)
        return {
          state: "input",
          field: "route",
          label: "选择路线",
          choices: valid.map((r) => ({ id: r.id, label: r.name })),
        };
      detail = "沿" + route.name + "前进一格。";
      batch = [advance(ownerId, route)];
    }
    conflicts = existing.filter(
      (r) =>
        r.on.type === "core.command" && hasAction(r, "grid.step", "grid.move"),
    );
  } else if (key === "choose") {
    const passage = parent(node),
      flow = passage && parent(passage),
      to = node.props?.target;
    if (node.type !== "graph.choice" || flow?.type !== "graph.flow")
      return off("请选择段落里的选项");
    if (!isObject(to) || !flow.children?.some((c) => c.id === to.id))
      return off("请先连接同一流程的目标段落");
    batch = [
      {
        ownerId,
        on: { type: "core.command", args: {} },
        then: [
          {
            type: "graph.select",
            args: {
              graph: { ref: "node", id: flow.id },
              target: { ref: "prop", of: "self", key: "target" },
            },
          },
        ],
      },
    ];
    conflicts = existing.filter((r) => r.on.type === "core.command");
  } else if (key === "ending") {
    if (node.type !== "graph.passage") return off("请选择一个剧情段落");
    batch = [
      {
        ownerId,
        on: { type: "graph.entered", args: { scope: "target" } },
        then: [
          {
            type: "core.finish",
            args: { outcome: "success", message: "已抵达终点。" },
          },
        ],
      },
    ];
    conflicts = existing.filter((r) => r.on.type === "graph.entered");
  } else {
    if (node.type !== "grid.tile" || parent(node)?.type !== "grid.route")
      return off("请选择路线上的格子");
    const attrs = [...scene.attributes, ...game.attributes].filter(
      (a) => a.type === "integer" || a.type === "number",
    );
    if (!attrs.length) return off("需要先定义数值属性");
    const attr = byId(attrs, input.attribute ?? "");
    if (!attr)
      return {
        state: "input",
        field: "attribute",
        label: "选择目标属性",
        choices: attrs.map((a) => ({ id: a.id, label: a.label })),
      };
    batch = [
      landing(
        ownerId,
        attr.id,
        key === "landing-fee" ? -10 : 20,
        key === "low-value" ? 50 : undefined,
      ),
    ];
    conflicts = existing.filter((r) => r.on.type === "grid.arrived");
  }
  const matches = existing.filter((r) => batch.some((d) => sameRule(r, d)));
  const missing = batch.filter((d) => !matches.some((r) => sameRule(r, d)));
  if (!missing.length) return { state: "existing", existing: matches };
  const ids = snap.planIds(
    missing.map(() => ({ kind: "rule", sceneId, base: "rule" })),
  );
  const rules = missing.map((r, i) => ({ ...r, id: ids[i] }));
  const commands = rules.map((rule) => ({
    type: "insertRule" as const,
    sceneId,
    rule,
  }));
  const review = !!conflicts.length;
  return {
    state: review ? "review" : "ready",
    existing: conflicts,
    rules,
    command: commands.length === 1 ? commands[0] : { type: "batch", commands },
    detail:
      detail +
      (review
        ? "已有相关规则。会跳过完全相同的规则，新增操作可能绕过条件或重复结算。"
        : ""),
  };
}
