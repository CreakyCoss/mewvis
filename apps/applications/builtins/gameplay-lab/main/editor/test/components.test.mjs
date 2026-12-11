import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const { outputFiles } = await build({
  stdin: {
    contents: [
      'export * from "./components/catalog";',
      'export * from "./components/registry";',
      'export { createRun } from "./runtime/session";',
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
  canContain,
  componentRegistry,
  componentTree,
  createComponentRegistry,
  createNode,
  createRun,
  editableView,
  editorForNode,
  findNode,
  moveNode,
  templates,
} = compiled.exports;

test("adding one component module to the tree supplies its fields, hierarchy, and editor", () => {
  const timeline = {
    type: "timeline",
    label: "时间线",
    description: "按时间放置组件",
    fields: [
      {
        key: "duration",
        type: "number",
        label: "时长",
        default: 30,
        min: 1,
        max: 60,
      },
    ],
    editor: {
      View: () => null,
      summary: () => "时间线",
      hint: "将单位拖到时间点。",
      placement: {
        supports: (_view, _parent, type) => type === "actor",
        initial: () => ({ tick: 0 }),
        resolve(_, { tick }) {
          if (Number.isInteger(tick) && tick >= 0) return { tick };
        },
      },
    },
  };
  const grid = componentTree.children.find(
    ({ component }) => component.type === "grid",
  );
  const timelineChildren = grid.children.filter(({ component }) =>
    ["actor", "tile"].includes(component.type),
  );
  const tree = {
    ...componentTree,
    children: [
      ...componentTree.children,
      { component: timeline, children: timelineChildren },
    ],
  };
  const registry = createComponentRegistry(tree);
  assert.throws(
    () =>
      createComponentRegistry({
        ...tree,
        children: [...tree.children, { component: { ...timeline } }],
      }),
    /重复/,
  );

  const scene = blankScene();
  const track = addNode(scene, scene.root.id, "timeline", registry);
  assert.equal(findNode(scene, track).props.duration, 30);
  assert.equal(findNode(scene, track).editor, undefined);
  const id = addNode(scene, track, "actor", registry);
  const actor = findNode(scene, id);
  assert.equal(actor.props.tick, 0);
  assert.equal(
    editorForNode(registry, editableView(scene, id, registry)),
    timeline.editor,
  );
  const target = { viewId: track, position: { tick: 8 } };
  assert.equal(canContain("timeline", "tile", registry), true);
  assert.equal(addNode(scene, track, "tile", registry, target), undefined);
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

test("component creation and scene editing share the same containment rules", () => {
  assert.equal(canContain("grid", "tile"), true);
  assert.equal(canContain("route", "tile"), true);
  assert.equal(canContain("route", "actor"), false);
  assert.equal(canContain("tile", "choice"), false);
  assert.throws(
    () => createNode("route", { children: [createNode("actor")] }),
    /actor.*route/,
  );

  const board = templates[0].create();
  const id = addNode(board, "circuit", "tile", componentRegistry, {
    viewId: "board",
    position: { x: 0, y: 0 },
  });
  assert.equal(findNode(board, "circuit").children.at(-1).id, id);

  const adventure = templates[2].create();
  assert.equal(
    addNode(adventure, "story", "choice", componentRegistry),
    undefined,
  );
  const choice = addNode(adventure, "jetty", "choice", componentRegistry);
  assert.equal(findNode(adventure, "jetty").children.at(-1).id, choice);
});

test("grid limits and graph layout are applied through the same scene editing functions", () => {
  const board = templates[0].create();
  const drop = { viewId: "board", position: { x: 10, y: 0 } };
  assert.equal(
    addNode(board, "board", "tile", componentRegistry, drop),
    undefined,
  );
  assert.equal(moveNode(board, "market", componentRegistry, drop), false);
  assert.equal(findNode(board, "market").props.x, 4);

  const adventure = templates[2].create();
  assert.equal(findNode(adventure, "story").type, "graph");
  const id = addNode(adventure, "story", "passage", componentRegistry);
  const node = findNode(adventure, id);
  assert.equal(node.props.x, 24);
  assert.equal(node.props.y, 164);
  assert.equal(
    moveNode(adventure, id, componentRegistry, {
      viewId: "story",
      position: { x: 2500, y: -20 },
    }),
    true,
  );
  assert.equal(node.props.x, 2400);
  assert.equal(node.props.y, 0);
});

test("the graph editor and preview can use a node type outside the story template", () => {
  const checkpoint = {
    type: "checkpoint",
    label: "检查点",
    description: "流程中的一步",
    fields: [],
  };
  const registry = createComponentRegistry({
    ...componentTree,
    children: componentTree.children.map((entry) =>
      entry.component.type === "graph"
        ? { ...entry, children: [...entry.children, { component: checkpoint }] }
        : entry,
    ),
  });
  const scene = blankScene();
  const graphId = addNode(scene, scene.root.id, "graph", registry);
  const checkpointId = addNode(scene, graphId, "checkpoint", registry, {
    viewId: graphId,
    position: { x: 120, y: 45 },
  });
  const graph = findNode(scene, graphId);
  assert.equal(graph.children[0].id, checkpointId);
  assert.deepEqual(graph.children[0].props, { x: 120, y: 45 });
  assert.equal(
    registry.components.graph.preview.current(createRun(scene), graph).id,
    checkpointId,
  );
});
