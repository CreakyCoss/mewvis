import { graph } from "./canvases/graph";
import { grid } from "./canvases/grid";
import { actor } from "./nodes/actor";
import { choice } from "./nodes/choice";
import { passage } from "./nodes/passage";
import { route } from "./nodes/route";
import { scene } from "./nodes/scene";
import { tile } from "./nodes/tile";
import type { ComponentEntry } from "../../../core/components/registry";

const tileEntry = { component: tile };

export const componentTree: ComponentEntry = {
  component: scene,
  children: [
    {
      component: grid,
      children: [
        { component: route, children: [tileEntry] },
        tileEntry,
        { component: actor },
      ],
    },
    {
      component: graph,
      children: [{ component: passage, children: [{ component: choice }] }],
    },
  ],
};
