import type {
  AuthorField,
  Predicate,
  Rule,
  Scene,
} from "../../editor/protocol";
import {
  attr,
  change,
  check,
  command,
  expose,
  finish,
  integer,
  node,
  numberParam,
  param,
  part,
  ref,
  rule,
  set,
  single,
  text,
} from "../presets";
import { passages } from "./passages";
import harbor from "../../../assets/fog-harbor.webp?inline";

export const story = single(
  {
    id: "story",
    title: "雾灯渡口",
    version: "1.0.0",
    requires: { core: 1, graph: 1 },
    summary: "涨潮前找出假航标的秘密。每一次选择都会改变渡船和镇民的命运。",
    tags: ["剧情", "分支选择"],
    cover: harbor,
    entries: { game: { label: "创建游戏" }, scene: { label: "添加故事" } },
    inputs: [
      {
        id: "tide",
        label: "起始潮汐余量",
        type: "integer",
        min: 0,
        max: 999,
        default: 5,
      },
      {
        id: "stairs",
        label: "石阶消耗",
        type: "integer",
        min: 0,
        max: 999,
        default: 1,
      },
      {
        id: "entry",
        label: "开场段落",
        type: "enum",
        default: "jetty",
        choices: passages.map((p) => ({ label: p.name, value: p.id })),
      },
    ],
    assets: [
      { id: "harbor", type: "image/webp", source: harbor, required: false },
    ],
  },
  (id, input) => {
    const parameters = [
      numberParam("tide", "起始潮汐余量", Number(input.tide), 999),
      numberParam("stairs", "石阶消耗", Number(input.stairs), 999),
    ];
    const graph = ref("story"),
      tide = attr("tide", graph);
    const rules: Rule[] = [],
      fields: AuthorField[] = [];
    const chapters = passages.map(({ id, name, body, choices, ending }) => {
      const content = node("graph.passage", id, name, { body }, []);
      fields.push({
        id: id + "-body",
        label: name,
        group: "段落正文",
        target: { kind: "prop", nodeId: id, key: "body" },
      });
      if (ending)
        rules.push(
          rule(id, id + "-end", part("graph.entered", { scope: "target" }), [
            finish(ending.outcome, ending.message),
          ]),
        );
      if (choices)
        for (const choice of [
          ...choices,
          {
            id: id + "-withdraw",
            label: "先撤到高处等待退潮",
            to: "retreat",
            cost: 0,
          },
        ]) {
          const { id: key, label, to, cost = 1, requires, gain } = choice;
          const caption = "title-" + key,
            price = key === "walk-road" ? "stairs" : key + "-cost";
          const fee = param(price);
          if (cost && price !== "stairs")
            parameters.push(numberParam(price, label + "消耗", cost, 999));
          const when: Predicate[] = [],
            actions = [];
          if (cost) {
            when.push(check(tide, "gte", fee));
            actions.push(change(tide, { neg: fee }));
          }
          if (requires) when.push(check(attr(requires, graph), "eq", 1));
          if (gain) actions.push(set(attr(gain, graph), 1));
          actions.push(
            part("graph.select", {
              graph,
              target: { ref: "prop", of: "self", key: "target" },
            }),
          );
          const title = { ref: "prop", of: "self", key: "caption" };
          rules.push(
            rule(
              key,
              key,
              command(
                cost ? text(title, " · ", fee, " 潮汐") : title,
                requires
                  ? "缺少" +
                      (requires === "oil" ? "灯油" : "证据") +
                      "或潮汐不足"
                  : "潮汐不足",
              ),
              actions,
              when.length ? { all: when } : undefined,
            ),
          );
          content.children!.push(
            node("graph.choice", key, label, {
              target: ref(to),
              caption: label,
            }),
          );
          fields.push({
            id: caption,
            label: name + " · " + label,
            group: "选项文字",
            target: { kind: "prop", nodeId: key, key: "caption" },
          });
          fields.push({
            id: key + "-target",
            label,
            group: "选项去向",
            target: { kind: "prop", nodeId: key, key: "target" },
          });
        }
      return content;
    });
    const flow = {
      ...node(
        "graph.flow",
        "story",
        "雾灯渡口的选择",
        {
          entry: ref(String(input.entry)),
          image: { ref: "asset", id: "harbor" },
        },
        chapters,
      ),
      initial: { tide: param("tide"), evidence: 0, oil: 0 },
    };
    const scene: Scene = {
      id,
      name: "雾灯渡口",
      root: node("core.root", "root", "场景", {}, [flow]),
      parameters,
      rules,
      attributes: [
        integer("tide", "潮汐余量", 999),
        integer("evidence", "证据", 1),
        integer("oil", "灯油", 1),
      ],
      authoring: {
        fields: [
          ...expose(parameters, (p) =>
            p.id === "stairs" || p.id === "tide" ? "潮汐设置" : "行动消耗",
          ),
          {
            id: "entry",
            label: "开场段落",
            target: { kind: "prop", nodeId: "story", key: "entry" },
            group: "潮汐设置",
          },
          ...fields,
        ],
        positions: passages.map((p) => ({ nodeId: p.id, x: p.x, y: p.y })),
      },
    };
    return { scene };
  },
);
