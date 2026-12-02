import type { NarrativeModel } from "./model";

export function createStoryBaseline(): NarrativeModel {
  return {
    format: "gameplay-narrative-v1",
    id: "fog-harbor",
    name: "雾港来信",
    characters: [],
    description: "在封港前找到通行证，决定是否为一封信出海。",
    startNode: "pier",
    variables: [
      { id: "permit", name: "已取得通行证", type: "boolean", initial: false },
    ],
    nodes: [
      {
        id: "pier",
        title: "雾中的末班船",
        text: "潮水漫过石阶。末班船即将离港，你要把一封信送到对岸。守门人只让持证的人登船。",
        speaker: "",
        ending: false,
        choices: [
          {
            id: "permit",
            label: "到值班室领通行证",
            target: "pier",
            conditions: [{ variable: "permit", op: "eq", value: false }],
            effects: [{ variable: "permit", operation: "set", value: true }],
          },
          {
            id: "board",
            label: "出示通行证登船",
            target: "sail",
            conditions: [{ variable: "permit", op: "eq", value: true }],
            effects: [],
          },
          {
            id: "stay",
            label: "把信留在值班室",
            target: "shore",
            conditions: [],
            effects: [],
          },
        ],
      },
      {
        id: "sail",
        title: "驶向对岸",
        text: "你上了船。天亮前，你会亲手把信交给收信人。",
        speaker: "",
        ending: true,
        choices: [],
      },
      {
        id: "shore",
        title: "留在岸上",
        text: "你把信交给值班员，约好由清晨的邮船捎往对岸。",
        speaker: "",
        ending: true,
        choices: [],
      },
    ],
  };
}
