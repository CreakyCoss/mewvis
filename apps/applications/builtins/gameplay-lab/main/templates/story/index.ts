import { part } from "../../editor/core/behaviors/resolve";
import type { EditorConfig } from "../../editor/core/definition";
import type { Scene } from "../../editor/core/scene/model";
import { templateRules } from "../rules";

type Item = "evidence" | "oil";

interface Choice {
  id: string;
  label: string;
  to: string;
  cost?: number;
  requires?: Item;
  gain?: Item;
}

interface Passage {
  id: string;
  name: string;
  x: number;
  y: number;
  body: string;
  choices?: readonly Choice[];
  ending?: { outcome: "success" | "failure"; message: string };
}

const tide = 5;

const passages: readonly Passage[] = [
  {
    id: "jetty",
    name: "雾中的码头",
    x: 36,
    y: 350,
    body: "真正的航标灯熄灭了。对岸却亮起一盏跟潮水一起晃动的假灯，镇民正排队上船。你答应老守灯人，在涨潮前让大家找到安全的路。\n\n每次行动通常耗费一点潮汐余量。追查假航标需要证据，重亮塔灯需要灯油。潮水逼近时，可以先带人撤到高处。",
    choices: [
      { id: "board-boat", label: "登上渡船", to: "ferry" },
      { id: "walk-road", label: "沿石阶去塔楼", to: "lighthouse" },
      { id: "search-store", label: "查看码头仓库", to: "warehouse" },
    ],
  },
  {
    id: "warehouse",
    name: "湿透的货单",
    x: 260,
    y: 118,
    body: "仓管员将门撑开一条缝。桌上的货单记着一笔盖错印章的灯油，架上还有一壶。水已经漫过门槛，你需要决定先带走什么。",
    choices: [
      {
        id: "take-ledger",
        label: "抄录货单，取得证据",
        to: "ledger",
        gain: "evidence",
      },
      { id: "take-oil", label: "带走剩余的灯油", to: "oil-room", gain: "oil" },
    ],
  },
  {
    id: "ledger",
    name: "逆潮的采购单",
    x: 500,
    y: 40,
    body: "账单写着「浮台灯油」，收货人却不是灯塔。仓管员把收据压在你掌心：『给船夫看这枚印。他知道浮台下面是什么。』",
    choices: [{ id: "ledger-return", label: "带证据返回码头", to: "jetty" }],
  },
  {
    id: "oil-room",
    name: "最后一壶灯油",
    x: 500,
    y: 202,
    body: "你把油壶从架上取下。仓管员递给你一块干布，又指了指山上：『下方的旧航道还有浅滩。只要塔灯亮起来，船夫就能绕过去。』",
    choices: [{ id: "oil-return", label: "带灯油返回码头", to: "jetty" }],
  },
  {
    id: "ferry",
    name: "最后一班船",
    x: 260,
    y: 358,
    body: "船夫把缆绳绕回柱子。『平时我看塔灯。今晚有人叫我跟着那盏会动的灯。』船舱里挤满了人，他等你给一个能让他改航的理由。",
    choices: [
      {
        id: "show-ledger",
        label: "出示货单，请船夫改航",
        to: "truth",
        requires: "evidence",
      },
      { id: "test-water", label: "去船头看水流", to: "bow" },
      { id: "follow-false-light", label: "相信浮灯，立即开船", to: "grounded" },
    ],
  },
  {
    id: "bow",
    name: "水面下的石脊",
    x: 506,
    y: 478,
    body: "你把长篙探进水里，听见篙头擦过尖石。浮灯后面不是港口，只是一条漂着木屑的浅沟。船夫等着你回话。",
    choices: [
      { id: "bow-return", label: "回码头寻找别的办法", to: "jetty" },
      { id: "hold-ferry", label: "让渡船留在岸边", to: "retreat", cost: 0 },
    ],
  },
  {
    id: "lighthouse",
    name: "山上的灯",
    x: 260,
    y: 650,
    body: "守灯人正拆开生锈的灯罩。镜片完好，油箱却是空的。窗下有一条系着白布的山路，也能把人带出潮水范围。",
    choices: [
      {
        id: "ignite-beacon",
        label: "倒入灯油，重亮航标",
        to: "beacon",
        requires: "oil",
      },
      { id: "go-back-for-oil", label: "返回码头寻找灯油", to: "jetty" },
    ],
  },
  {
    id: "truth",
    name: "结局 · 拆穿假航标",
    x: 770,
    y: 305,
    body: "船夫认出了收据上的印章。他把灯挂到艉柱，让后一艘船跟着自己绕开石脊。天亮前，两船乘客都到了对岸，你把货单交给了来调查浮标的巡夜人。",
    ending: {
      outcome: "success",
      message: "你凭证据说服了船夫，所有乘客安全抵岸。",
    },
  },
  {
    id: "grounded",
    name: "结局 · 搁浅",
    x: 770,
    y: 470,
    body: "船朝着随潮摇晃的灯驶去。尖石擦过船底，船身一下歪向右舷。你和船夫把人带到露出水面的石脊上，渡船却只能留在浅沟里。",
    ending: { outcome: "failure", message: "渡船跟随假灯搁浅，未能到达对岸。" },
  },
  {
    id: "beacon",
    name: "结局 · 长夜明灯",
    x: 770,
    y: 638,
    body: "塔灯重新扫过江面，照出两盏灯之间那道危险的石脊。船夫摇响铜铃，调转船头。对岸也亮起了回应的灯，你终于能松开握紧的窗框。",
    ending: {
      outcome: "success",
      message: "航标重新点亮，渡船沿旧航道安全过江。",
    },
  },
  {
    id: "retreat",
    name: "结局 · 高处等潮",
    x: 770,
    y: 803,
    body: "你沿白布路标把镇民带到高处，用铃声让渡船留在岸边。大家熬过了夜潮。要等天亮，才能查出谁把假灯放进了江心。",
    ending: { outcome: "success", message: "镇民平安度过涨潮，渡口暂时关闭。" },
  },
];

export function createStory(config: EditorConfig, name = "雾灯渡口"): Scene {
  const { createNode, createScene, behaviors } = config;
  const { rule, command, signal, emit, compare, adjust, finish } =
    templateRules(behaviors);
  const journal = { node: "story" };
  const choose = signal("story.choose", "source");
  const switchPassage = part("select-child", behaviors.actions, {
    container: "story",
  });
  const safeExit = {
    id: "withdraw",
    label: "先撤到高处等待退潮",
    to: "retreat",
    cost: 0,
  };
  const endings = new Map(passages.map(({ id, ending }) => [id, ending]));

  function createChoice(
    passageId: string,
    { id, label, to, cost = 1, requires, gain }: Choice,
  ) {
    const checks = cost ? [compare("tide", "gte", cost, journal)] : [];
    if (requires) checks.push(compare(requires, "eq", 1, journal));
    const rules = [rule("choose", command(), emit("story.choose"), checks)];
    if (cost)
      rules.push(
        rule("spend-time", choose, adjust("tide", -cost, journal, "silent")),
      );
    if (gain) rules.push(rule("gain-item", choose, adjust(gain, 1, journal)));
    rules.push(rule("travel", choose, switchPassage));
    const ending = endings.get(to);
    if (ending)
      rules.push(rule("end", choose, finish(ending.outcome, ending.message)));

    return createNode("choice", {
      id: id === safeExit.id ? `${passageId}-withdraw` : id,
      name: label,
      props: { target: to },
      behaviors: rules,
    });
  }

  return createScene(
    name,
    [
      createNode("graph", {
        id: "story",
        name: "雾灯渡口的选择",
        props: { entry: "jetty" },
        attributes: { tide, evidence: 0, oil: 0 },
        children: passages.map(({ id, name, x, y, body, choices }) =>
          createNode("passage", {
            id,
            name,
            props: { x, y, body },
            children: choices
              ? [...choices, safeExit].map((choice) => createChoice(id, choice))
              : [],
          }),
        ),
      }),
    ],
    [
      { id: "tide", label: "潮汐余量", initial: tide, min: 0, max: tide },
      { id: "evidence", label: "证据", initial: 0, min: 0, max: 1 },
      { id: "oil", label: "灯油", initial: 0, min: 0, max: 1 },
    ],
  );
}
