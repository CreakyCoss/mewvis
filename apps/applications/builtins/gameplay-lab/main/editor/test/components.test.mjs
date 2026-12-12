import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const { outputFiles } = await build({
  stdin: {
    contents: [
      'export { createElement } from "react";',
      'export { renderToStaticMarkup } from "react-dom/server";',
      'export { templates } from "../templates";',
      'export { part } from "./core/behaviors/resolve";',
      'export * from "./core/components/registry";',
      'export { componentTree } from "./editors/default/components/tree";',
      'export { defaultEditor } from "./editors/default";',
      'export * from "./index";',
      'export { readSceneFile, serializeSceneFile } from "./scene-file";',
      'export { ScenePlayback as Preview } from "./shell/preview/ScenePlayback";',
      'export { createRun, runAction, controls } from "./core/runtime/session";',
      'export * from "./core/scene/edit";',
      'export * from "./core/scene/model";',
      'export { Inspector } from "./shell/panels/Inspector";',
    ].join("\n"),
    resolveDir: fileURLToPath(new URL("../", import.meta.url)),
  },
  bundle: true,
  loader: { ".css": "empty" },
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
  canContain,
  componentTree,
  controls,
  createComponentRegistry,
  createEditorConfig,
  createEditorRegistry,
  createElement,
  createRule,
  createRun,
  defaultEditor,
  editorRegistry,
  editableView,
  editorForNode,
  findNode,
  moveNode,
  parseScene,
  readSceneFile,
  serializeSceneFile,
  part,
  Preview,
  SceneEditor,
  ScenePreview,
  Inspector,
  renderToStaticMarkup,
  runAction,
  templates,
} = compiled.exports;

const defaultEditorConfig = editorRegistry.resolve().config;
const {
  components: componentRegistry,
  behaviors: behaviorRegistry,
  createNode,
  createScene,
} = defaultEditorConfig;

test("a grid background is configured in the scene, independent of its name or loop rules", () => {
  const preview = (scene) =>
    renderToStaticMarkup(
      createElement(Preview, {
        scene,
        registry: componentRegistry,
        behaviors: behaviorRegistry,
      }),
    );
  const grid = createNode("grid", {
    name: "河岸地图",
    children: [
      createNode("route", {
        id: "path",
        children: [
          createNode("tile", { props: { x: 0, y: 0 } }),
          createNode("tile", { props: { x: 1, y: 0 } }),
        ],
      }),
      createNode("actor", {
        props: { x: 0, y: 0 },
        behaviors: [
          createRule({
            event: part("command", behaviorRegistry.events, {
              label: "走一步",
            }),
            conditions: [],
            action: part("move-route", behaviorRegistry.actions, {
              route: "path",
              boundary: "wrap",
            }),
          }),
        ],
      }),
    ],
  });
  delete grid.props.background;
  const neutral = preview(createScene("自建棋盘", [grid]));
  assert.match(neutral, /data-background="plain"/);
  assert.match(neutral, /aria-label="落点预览"/);

  const board = templates[0].create(defaultEditorConfig);
  findNode(board, "board").name = "新名字";
  assert.match(preview(board), /data-background="riverbank"/);
});

test("editor IDs supply independent canvas definitions to the same shell and scene file format", () => {
  const board = {
    type: "custom-board",
    label: "专用棋盘画布",
    description: "测试画布",
    fields: [],
    editor: {
      View: ({ select }) =>
        createElement("p", null, select ? "专用编辑画布" : "专用试玩画布"),
      summary: () => "专用棋盘",
      hint: "测试画布",
    },
  };
  const alternate = {
    id: "board-designer",
    label: "专用棋盘",
    definition: {
      componentTree: {
        component: componentTree.component,
        children: [{ component: board }],
      },
      behaviorItems: [],
    },
  };
  const registry = createEditorRegistry([defaultEditor, alternate], "default");
  assert.deepEqual(
    registry.list().map(({ id }) => id),
    ["default", alternate.id],
  );
  assert.ok(registry.resolve().config.components.components.graph);
  assert.equal(
    registry.resolve(alternate.id).config.components.components.graph,
    undefined,
  );
  assert.throws(() => registry.resolve("unknown"), /未注册的编辑器/);
  assert.throws(
    () => createEditorRegistry([defaultEditor, defaultEditor], "default"),
    /重复/,
  );

  const defaultMarkup = renderToStaticMarkup(
    createElement(SceneEditor, { registry, close() {} }),
  );
  assert.match(defaultMarkup, /场景树/);
  assert.match(defaultMarkup, /搭建你的场景/);
  assert.doesNotMatch(defaultMarkup, /场景预设/);
  const editor = registry.resolve(alternate.id);
  const scene = editor.config.createScene("测试地图", [
    editor.config.createNode(board.type),
  ]);
  const customMarkup = renderToStaticMarkup(
    createElement(SceneEditor, {
      registry,
      editorId: alternate.id,
      initialScene: scene,
      close() {},
    }),
  );
  assert.match(customMarkup, /场景树/);
  assert.match(customMarkup, /属性检查器/);
  assert.match(customMarkup, /专用编辑画布/);

  const preview = renderToStaticMarkup(
    createElement(ScenePreview, {
      registry,
      editorId: alternate.id,
      scene: JSON.stringify(scene),
    }),
  );
  assert.match(preview, /试玩控制/);
  assert.match(preview, /专用试玩画布/);

  assert.deepEqual(
    readSceneFile(serializeSceneFile(editor.id, scene), registry),
    {
      ok: true,
      editor,
      scene,
    },
  );
  assert.equal(readSceneFile("{", registry).path, "$");
  assert.equal(
    readSceneFile(serializeSceneFile("unknown", scene), registry).path,
    "$.editorId",
  );
  assert.equal(
    readSceneFile(serializeSceneFile("default", scene), registry).path,
    "$.scene.root.children[0].type",
  );
});

test("one editor definition supplies component editing and the same custom behavior to the inspector and preview", () => {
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
  const event = {
    kind: "event",
    id: "test-signal",
    label: "测试信号",
    fields: [],
    matches: ({ event }) => event.type === "test-signal",
    control: (owner) => ({
      label: "发送测试信号",
      event: { type: "test-signal", actorId: owner.id },
    }),
  };
  const action = {
    kind: "action",
    id: "test-report",
    label: "测试动作",
    fields: [
      { type: "text", key: "message", label: "消息", default: "扩展已执行" },
    ],
    ready: () => true,
    execute: (ctx, { message }) => ctx.report(message),
  };
  const config = createEditorConfig({
    componentTree: tree,
    behaviorItems: [event, action],
  });
  const { components: registry, behaviors } = config;
  assert.throws(
    () =>
      createComponentRegistry({
        ...tree,
        children: [...tree.children, { component: { ...timeline } }],
      }),
    /重复/,
  );

  const scene = config.createScene("空白场景");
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

  actor.behaviors.push(
    createRule({
      event: part(event.id, behaviors.events),
      conditions: [],
      action: part(action.id, behaviors.actions),
    }),
  );
  const inspector = renderToStaticMarkup(
    createElement(Inspector, { scene, node: actor, registry, behaviors }),
  );
  assert.match(inspector, /测试动作/);
  assert.match(inspector, /aria-label="消息"/);
  const preview = renderToStaticMarkup(
    createElement(Preview, {
      scene: JSON.stringify(scene),
      initialView: track,
      registry,
      behaviors,
    }),
  );
  assert.match(preview, /发送测试信号/);
  const run = createRun(scene, behaviors);
  assert.equal(
    runAction(run, controls(run, findNode(run.scene, track))[0]).message,
    "扩展已执行",
  );

  const board = templates[0].create(defaultEditorConfig);
  const placed = addNode(board, "board", "actor", registry, {
    viewId: "board",
    position: { x: 1, y: 3 },
  });
  assert.equal(findNode(board, placed).props.y, 3);
});

test("the scene parser validates document shape, registered types, hierarchy, and references", () => {
  const scene = templates[2].create(defaultEditorConfig);
  const parse = (raw) => parseScene(raw, defaultEditorConfig);
  assert.deepEqual(parse(JSON.stringify(scene)), { ok: true, scene });
  assert.deepEqual(parse("{"), {
    ok: false,
    path: "$",
    message: "场景文件不是有效的 JSON。",
  });
  assert.equal(parse({ ...scene, version: 2 }).path, "$.version");

  const graphPath = "$.root.children[0]";
  const firstNodePath = `${graphPath}.children[0]`;
  const firstChoicePath = `${firstNodePath}.children[0]`;
  const cases = [
    [
      `${graphPath}.type`,
      (graph) => {
        graph.type = "unknown";
      },
    ],
    [
      `${firstNodePath}.type`,
      (graph) => {
        graph.children[0].type = "grid";
      },
    ],
    [
      `${graphPath}.children[1].id`,
      (graph) => {
        graph.children[1].id = graph.children[0].id;
      },
    ],
    [
      `${firstNodePath}.props.x`,
      (graph) => {
        graph.children[0].props.x = 9000;
      },
    ],
    [
      `${graphPath}.props.entry`,
      (graph) => {
        graph.props.entry = "board-boat";
      },
    ],
    [
      `${firstChoicePath}.props.target`,
      (graph) => {
        graph.children[0].children[0].props.target = "missing";
      },
    ],
    [
      `${firstChoicePath}.behaviors[0]`,
      (graph) => {
        graph.children[0].children[0].behaviors[0].action.type = "unknown";
      },
    ],
  ];
  for (const [path, invalidate] of cases) {
    const invalid = structuredClone(scene);
    invalidate(invalid.root.children[0]);
    const result = parse(invalid);
    assert.equal(result.ok, false);
    assert.equal(result.path, path);
  }

  const invalidPreview = renderToStaticMarkup(
    createElement(Preview, {
      scene: { ...scene, version: 2 },
      registry: componentRegistry,
      behaviors: behaviorRegistry,
    }),
  );
  assert.match(invalidPreview, /场景校验失败/);
  assert.match(invalidPreview, /\$\.version/);
});

test("component creation and scene editing share the same containment rules", () => {
  assert.equal(canContain("grid", "tile", componentRegistry), true);
  assert.equal(canContain("route", "tile", componentRegistry), true);
  assert.equal(canContain("route", "actor", componentRegistry), false);
  assert.equal(canContain("tile", "choice", componentRegistry), false);
  assert.throws(
    () => createNode("route", { children: [createNode("actor")] }),
    /actor.*route/,
  );

  const board = templates[0].create(defaultEditorConfig);
  const id = addNode(board, "circuit", "tile", componentRegistry, {
    viewId: "board",
    position: { x: 0, y: 0 },
  });
  assert.equal(findNode(board, "circuit").children.at(-1).id, id);

  const adventure = templates[2].create(defaultEditorConfig);
  assert.equal(
    addNode(adventure, "story", "choice", componentRegistry),
    undefined,
  );
  const choice = addNode(adventure, "jetty", "choice", componentRegistry);
  assert.equal(findNode(adventure, "jetty").children.at(-1).id, choice);
});

test("grid limits and graph layout are applied through the same scene editing functions", () => {
  const board = templates[0].create(defaultEditorConfig);
  const drop = { viewId: "board", position: { x: 10, y: 0 } };
  assert.equal(
    addNode(board, "board", "tile", componentRegistry, drop),
    undefined,
  );
  assert.equal(moveNode(board, "market", componentRegistry, drop), false);
  assert.equal(findNode(board, "market").props.x, 4);

  const adventure = templates[2].create(defaultEditorConfig);
  assert.equal(findNode(adventure, "story").type, "graph");
  const count = findNode(adventure, "story").children.length;
  const id = addNode(adventure, "story", "passage", componentRegistry);
  const node = findNode(adventure, id);
  assert.equal(node.props.x, 24 + (count % 3) * 204);
  assert.equal(node.props.y, 32 + Math.floor(count / 3) * 132);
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
  const scene = defaultEditorConfig.createScene("空白场景");
  const graphId = addNode(scene, scene.root.id, "graph", registry);
  const checkpointId = addNode(scene, graphId, "checkpoint", registry, {
    viewId: graphId,
    position: { x: 120, y: 45 },
  });
  const graph = findNode(scene, graphId);
  assert.equal(graph.children[0].id, checkpointId);
  assert.deepEqual(graph.children[0].props, { x: 120, y: 45 });
  assert.equal(
    registry.components.graph.preview.current(
      createRun(scene, behaviorRegistry),
      graph,
    ).id,
    checkpointId,
  );
});
