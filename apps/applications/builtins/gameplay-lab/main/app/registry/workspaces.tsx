import type { ComponentType } from "react";
import type { AnyProject } from "../projects/model";
import {
  isDoudizhuProject,
  isBoardProject,
  isNarrativeProject,
  isTurnProject,
} from "../projects/model";
import BoardProjectPage from "../projects/board-economy/ProjectPage";
import NumericWorkspace from "../workspaces/turn/Workspace";
import NarrativeProjectPage from "../projects/branching-story/ProjectPage";
import type { FrameworkId } from "../../game-design/shared/gameplay-contracts";
import DoudizhuWorkspace from "../workspaces/doudizhu/Workspace";
export interface FrameworkWorkspaceProps {
  initialProject: AnyProject;
  onExit(): void;
}
const numeric: ComponentType<FrameworkWorkspaceProps> = (props) =>
  isTurnProject(props.initialProject) ? (
    <NumericWorkspace
      initialProject={props.initialProject}
      onExit={props.onExit}
    />
  ) : null;
const story: ComponentType<FrameworkWorkspaceProps> = (props) =>
  isNarrativeProject(props.initialProject) ? (
    <NarrativeProjectPage
      initialProject={props.initialProject}
      onExit={props.onExit}
    />
  ) : null;
const landlord: ComponentType<FrameworkWorkspaceProps> = (props) =>
  isDoudizhuProject(props.initialProject) ? (
    <DoudizhuWorkspace
      initialProject={props.initialProject}
      onExit={props.onExit}
    />
  ) : null;
const board: ComponentType<FrameworkWorkspaceProps> = (props) =>
  isBoardProject(props.initialProject) ? (
    <BoardProjectPage
      initialProject={props.initialProject}
      onExit={props.onExit}
    />
  ) : null;
const workspaces: Record<
  FrameworkId,
  ComponentType<FrameworkWorkspaceProps>
> = {
  "card-scoring": numeric,
  "resource-development": numeric,
  "branching-story": story,
  doudizhu: landlord,
  "board-economy": board,
};
export const frameworkWorkspace = (project: AnyProject) =>
  project.direction
    ? workspaces[project.direction]
    : isBoardProject(project)
      ? board
      : isNarrativeProject(project)
        ? story
        : numeric;
