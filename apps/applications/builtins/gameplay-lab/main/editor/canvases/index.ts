import { graphCanvas } from "./graph";
import { gridCanvas } from "./grid";
import { createCanvasRegistry } from "./registry";

export const canvases = createCanvasRegistry([gridCanvas, graphCanvas]);
