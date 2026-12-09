import type { IntegerField } from "../../structures/fields";

export const boardEconomyDefinition = {
  id: "board-economy",
  gameType: "board",
  name: "环形经济棋盘",
  description:
    "两位玩家掷骰前进，购买地产、支付租金，通过现金流与资产归属展开竞争。",
  simulator: { id: "board-economy", version: 1 },
  schema: "gameplay-board-economy-v1",
  scope:
    "双人环形棋盘、起点收入、购买与跳过、自动收租、现金不足付租时破产、基础自动玩家及冻结回放。",
} as const;

export const boardTileTypes = ["start", "property", "rest"] as const;
export const boardMoneyLimit = 1_000_000;

export const boardPropertyFields = [
  {
    key: "price",
    label: "售价",
    accessibleName: "价格",
    min: 1,
    max: boardMoneyLimit,
  },
  {
    key: "rent",
    label: "租金",
    accessibleName: "租金",
    min: 1,
    max: boardMoneyLimit,
  },
] as const satisfies readonly IntegerField<"price" | "rent">[];

export const boardRuleFields = [
  {
    key: "initialCash",
    label: "每位玩家初始资金",
    accessibleName: "初始资金",
    min: 1,
    max: boardMoneyLimit,
  },
  {
    key: "salary",
    label: "每次经过起点收入",
    accessibleName: "起点收入",
    min: 0,
    max: boardMoneyLimit,
  },
  {
    key: "diceSides",
    label: "骰子面数",
    accessibleName: "骰子面数",
    min: 2,
    max: 6,
  },
  {
    key: "maxTurns",
    label: "最多回合",
    accessibleName: "回合上限",
    min: 1,
    max: 200,
  },
] as const satisfies readonly IntegerField<
  "initialCash" | "salary" | "diceSides" | "maxTurns"
>[];
