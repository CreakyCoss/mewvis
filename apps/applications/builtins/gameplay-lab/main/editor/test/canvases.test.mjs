import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const { outputFiles } = await build({
  stdin: {
    contents: [
      'export * from "./canvases";',
      'export * from "./canvases/registry";',
      'export * from "./components/catalog";',
      'export * from "./scene/edit";',
      'export * from "./scene/model";',
      'export * from "./templates";',
    ].join("\n"),
    resolveDir: fileURLToPath(new URL("../", import.meta.url)),
  },
  bundle: true,
  platform: "node",
  format: "cjs",
  jsx: "automatic",
  write: false,
});

const compiled = { exports: {} };
new Function("require", "module", "exports", outputFiles[0].text)(
  createRequire(import.meta.url),
  compiled,
  compiled.exports,
);

const {
  addNode,
  blankScene,
  canvasForNode,
  canvases,
  components,
  createCanvasRegistry,
  createNode,
  editableView,
  findNode,
  moveNode,
  templates,
} = compiled.exports;

test("a registered canvas can place the same component with a different coordinate system", (t) => {
  const timeline = {
    id: "timeline",
    View: () => null,
    summary: () => "时间线",
    hint: "将单位拖到时间点。",
    placement: {
      nodeTypes: ["actor"],
      initial: () => ({ tick: 0 }),
      resolve(_, { tick }) {
        if (Number.isInteger(tick) && tick >= 0) return { tick };
      },
    },
  };
  const registry = createCanvasRegistry([...Object.values(canvases), timeline]);
  assert.throws(() => createCanvasRegistry([timeline, timeline]), /重复/);
  components.timeline = {
    label: "时间线",
    description: "按时间放置组件",
    fields: [],
    children: ["actor", "tile"],
    canvas: timeline.id,
  };
  t.after(() => delete components.timeline);

  const scene = blankScene();
  scene.root.children.push(createNode("timeline", { id: "track" }));
  const id = addNode(scene, "track", "actor", registry);
  const actor = findNode(scene, id);
  assert.equal(actor.props.tick, 0);
  assert.equal(
    canvasForNode(registry, editableView(scene, id, registry)),
    timeline,
  );
  const target = { viewId: "track", position: { tick: 8 } };
  assert.equal(addNode(scene, "track", "tile", registry, target), undefined);
  assert.equal(
    moveNode(scene, id, registry, { ...target, viewId: "other" }),
    false,
  );
  assert.equal(moveNode(scene, id, registry, target), true);
  assert.equal(actor.props.tick, 8);
  assert.equal(actor.props.x, 0);

  const board = templates[0].create();
  const placed = addNode(board, "board", "actor", registry, {
    viewId: "board",
    position: { x: 1, y: 3 },
  });
  assert.equal(findNode(board, placed).props.y, 3);
});

test("grid limits and graph layout are applied through the same scene editing functions", () => {
  const board = templates[0].create();
  const drop = { viewId: "board", position: { x: 10, y: 0 } };
  assert.equal(addNode(board, "board", "tile", canvases, drop), undefined);
  assert.equal(moveNode(board, "market", canvases, drop), false);
  assert.equal(findNode(board, "market").props.x, 4);

  const adventure = templates[2].create();
  const id = addNode(adventure, "story", "passage", canvases);
  const node = findNode(adventure, id);
  assert.equal(node.props.x, 24);
  assert.equal(node.props.y, 164);
  assert.equal(
    moveNode(adventure, id, canvases, {
      viewId: "story",
      position: { x: 2500, y: -20 },
    }),
    true,
  );
  assert.equal(node.props.x, 2400);
  assert.equal(node.props.y, 0);
});
