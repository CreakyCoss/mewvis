import type { EditorConfig } from "../editor/core/definition";
import type { Scene } from "../editor/core/scene/model";
import { createBoard } from "./board";
import { createStory } from "./story";
import { createTowerDefense } from "./tower-defense";

interface SceneTemplate {
  id: string;
  label: string;
  kind: string;
  editorId: string;
  create(config: EditorConfig, name?: string): Scene;
}

export const templates: readonly SceneTemplate[] = [
  {
    id: "board",
    label: "河岸棋盘",
    kind: "棋盘",
    editorId: "default",
    create: createBoard,
  },
  {
    id: "tower-defense",
    label: "峡谷塔防",
    kind: "塔防",
    editorId: "default",
    create: createTowerDefense,
  },
  {
    id: "story",
    label: "雾灯渡口",
    kind: "文字冒险",
    editorId: "default",
    create: createStory,
  },
];
