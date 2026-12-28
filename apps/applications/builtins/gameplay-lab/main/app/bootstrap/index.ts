import { createEditor } from "../../editor";
import { core } from "../../editor/modules/core";
import { grid } from "../../editor/modules/grid";
import { graph } from "../../editor/modules/graph";
import { createRenderer } from "../../renderer";
import {
  board,
  story,
  towerDefense,
  createTemplateCatalog,
} from "../../templates";
import { connectHost } from "../host";
import { createRepository } from "../projects/repository";
import { createCreation } from "../projects/creation";
import { createRecoveryStore } from "../workbench/recovery";
export function bootstrap() {
  const host = connectHost();
  const editor = createEditor({ modules: [core, grid, graph] });
  const catalog = createTemplateCatalog([board, towerDefense, story]);
  const renderer = createRenderer();
  return {
    editor,
    renderer,
    creation: createCreation(editor, catalog),
    repository: createRepository(
      editor,
      host.workspaces,
      host.files,
      host.storage,
    ),
    recovery: createRecoveryStore(editor, host.files, host.storage),
  };
}
