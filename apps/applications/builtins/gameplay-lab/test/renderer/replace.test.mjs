import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { full, fixture } from "../helpers.mjs";
const {
  editor,
  createRenderer,
  createPlayer,
  playerViews,
  editViews,
  createRunSession,
  createPlayHost,
  createEditSession,
  createEditHost,
} = full(`
 export * from "./renderer"
 export * from "./renderer/player"
 export * from "./app/play/run-session"
 export * from "./app/play/play-host"
 export * from "./app/workbench/edit-session"
 export * from "./app/workbench/edit-host"`);
const source = { name: "test", game: fixture("game.example.json"), assets: [] };
const html = (view, host) =>
  renderToStaticMarkup(createElement(view, { host, activate: () => () => {} }));
test("swap implementations, including a capability-only component, on a live run", () => {
  const run = createRunSession(editor, source, 1);
  const host = createPlayHost(run, {});
  const widget = ({ entity }) =>
    createElement("div", {}, "替换区域 " + entity.name);
  const custom = createPlayer(
    [
      ...playerViews,
      { id: "alternate", slot: "player", type: "grid.map", render: widget },
      {
        id: "marker",
        slot: "player",
        capability: "grid.movable",
        render: widget,
      },
    ],
    { player: { "grid.map": "alternate" } },
  );
  const input = host
    .read()
    .commands.find((c) => c.input.ruleId === "walk").input;
  assert.equal(host.send(input).status, "played");
  const before = run.current();
  assert.equal(html(custom, host).match(/替换区域/g)?.length, 2);
  assert.match(html(createPlayer([]), host), /41/);
  assert.match(html(createPlayer(), host), /gs-board/);
  assert.equal(run.current(), before);
  assert.equal(run.history().length, 1);
  assert.equal(host.send(input).status, "stale");
});
test("alternate controls, panels and canvases are locally composable on one edit session", () => {
  const edit = createEditSession(editor, { content: source }),
    host = createEditHost(editor, edit);
  host.focus({ kind: "node", sceneId: "quay", id: "merchant-01" });
  const views = [
    {
      slot: "field",
      type: "integer",
      id: "slider",
      render: (p) => createElement("b", null, "滑块 " + p.label),
    },
    {
      slot: "panel",
      capability: "grid.movable",
      id: "pose",
      render: () => createElement("i", null, "移动组件面板"),
    },
    {
      slot: "canvas",
      type: "grid.map",
      id: "map-edit",
      render: () => createElement("em", null, "另一幅画布"),
    },
  ];
  const ui = createRenderer({ views });
  assert.match(html(ui.SimpleEditor, host), /滑块 稳走费用/);
  const advanced = html(ui.AdvancedEditor, host);
  assert.match(advanced, /移动组件面板/);
  assert.match(advanced, /另一幅画布/);
  assert.doesNotMatch(
    html(createRenderer().AdvancedEditor, host),
    /另一幅画布/,
  );
  assert.equal(edit.read().past, 0);
});
