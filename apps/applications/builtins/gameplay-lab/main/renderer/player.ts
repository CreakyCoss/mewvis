import { createElement } from "react";
import {
  createViewRegistry,
  playerViews,
  type View,
  type Preference,
} from "./registry";
import { Player } from "./views/player/Player";
import type { PlayerProps } from "./contracts";
import "./theme/player.css";

export function createPlayer(
  views: readonly View[] = playerViews,
  preferences?: Preference,
) {
  const registry = createViewRegistry(views, preferences);
  return (props: PlayerProps) => createElement(Player, { ...props, registry });
}
export type { PlayerProps, PlayHost } from "./contracts";
