import {
  Box,
  UserRound,
  Flag,
  GitFork,
  Grid2X2,
  LayoutGrid,
  Route,
  ScrollText,
  Swords,
  TowerControl,
} from "lucide-react";
import { string, type Values } from "../core/scene/model";

const icons = {
  scene: Box,
  grid: LayoutGrid,
  route: Route,
  tile: Grid2X2,
  graph: GitFork,
  passage: ScrollText,
  choice: Flag,
};

export function NodeIcon({
  type,
  props = {},
  size = 16,
}: {
  type: string;
  props?: Values;
  size?: number;
}) {
  const figure = string(props, "figure");
  const Icon =
    type === "actor"
      ? figure === "tower"
        ? TowerControl
        : figure === "creature"
          ? Swords
          : UserRound
      : (icons[type as keyof typeof icons] ?? Box);
  return <Icon size={size} aria-hidden="true" strokeWidth={1.65} />;
}
