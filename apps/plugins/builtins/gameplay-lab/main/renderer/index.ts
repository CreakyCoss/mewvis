import { createElement, type ComponentType } from "react";
import { TrialPanel } from "./tools/TrialPanel";
import { createPlayer } from "./player";
import {
  createViewRegistry,
  editViews,
  playerViews,
  type View,
  type Preference,
} from "./registry";
import { SimpleEditor } from "./views/simple/SimpleEditor";
import { AdvancedEditor } from "./views/advanced/AdvancedEditor";
import type { EditorSurface } from "./views/shared/EditorSurface";
export type { EditorSurface } from "./views/shared/EditorSurface";
import type { PlayerProps, TrialProps } from "./contracts";
import "./theme/editor.css";

export type * from "./contracts";
export { editViews, playerViews } from "./registry";
export type {
  View,
  Preference,
  CanvasProps,
  FieldProps,
  PanelProps,
  PlayerRegionProps,
} from "./registry";
export function createRenderer({
  views = [...editViews, ...playerViews],
  preferences,
}: { views?: readonly View[]; preferences?: Preference } = {}) {
  const registry = createViewRegistry(views, preferences);
  return {
    SimpleEditor: (props: EditorSurface) =>
      createElement(SimpleEditor, { ...props, registry }),
    AdvancedEditor: (props: EditorSurface) =>
      createElement(AdvancedEditor, { ...props, registry }),
    Player: createPlayer(views, preferences),
    TrialPanel,
  };
}
export type Renderer = {
  SimpleEditor: ComponentType<EditorSurface>;
  AdvancedEditor: ComponentType<EditorSurface>;
  Player: ComponentType<PlayerProps>;
  TrialPanel?: ComponentType<TrialProps>;
};
