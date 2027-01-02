// Web-only fixture: production shell, routing, application detail and sandbox; all IPC stays in memory.
import React from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Routes, Route, NavLink } from "react-router";
import { platform } from "../../src/platform";
import { AppWorkspace } from "../../src/workbench/shell/layout/workspace";
import { ApplicationUiPage } from "../../src/workbench/pages/applications";
import { ApplicationRunPage } from "../../src/workbench/pages/applications/run";
import { usePluginCatalogStore } from "../../src/workbench/plugin-catalog";
let invalid = false;
import script from "../../../plugins/builtins/docs-reader/dist/mewvis/app-ui.js?raw";
import style from "../../../plugins/builtins/docs-reader/dist/mewvis/app-ui.css?raw";
import book from "../../../../docs/.generated/book.json";
import { createLibrary } from "../../../plugins/builtins/docs-reader/main/server/library.ts";
import "../../src/App.css";

if (platform.kind !== "web") throw new Error("仅允许浏览器内存验证");
const titleBar = new URLSearchParams(location.search).get("titleBar");
if (titleBar === "overlay" || titleBar === "native") {
  platform.window = {
    titleBarStyle: titleBar,
    startDragging: async () => {
      window.windowDragCount = (window.windowDragCount ?? 0) + 1;
    },
  };
}
const library = createLibrary(book);
const tools = {
  mewvis_docs_catalog: () => library.catalog(),
  mewvis_docs_read: ({ id }) => library.read(id),
  mewvis_docs_search: ({ query }) => library.search(query),
};
const applications = ["bundled", "installed"].flatMap((source) =>
  [
    { layout: "default" },
    { layout: "workspace" },
    { layout: "fullscreen" },
    { layout: "default", immersive: true },
    { layout: "fullscreen", immersive: true },
    { layout: "fullscreen", immersive: false },
    { layout: "workspace", immersive: true },
  ].map(({ layout, immersive }) => ({
    id: `@mewvis/docs-${source}-${layout}${immersive === undefined ? "" : `-immersive-${immersive}`}`,
    name: `文档中心 ${source} ${layout}${immersive === undefined ? "" : ` immersive-${immersive}`}`,
    version: "0.1.0",
    description: "应用工作区验证",
    source,
    error: null,
    uiError: null,
    ui: {
      kind: "sandbox",
      ...(layout === "default" ? {} : { layout }),
      ...(immersive === undefined ? {} : { immersive }),
    },
    permissions: [],
    tools: Object.keys(tools).map((name) => ({ name, description: name, parameters: { type: "object" } })),
  })),
);
const browserFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const path = new URL(input instanceof Request ? input.url : input, window.location.href).pathname;
  if (!path.startsWith("/api/")) return browserFetch(input, init);
  const command = decodeURIComponent(path.replace("/api/commands/", ""));
  const payload = JSON.parse(init?.body ?? "{}");
  if (command === "list_plugins")
    return Response.json(applications.map((app) => ({ ...app, enabled: true, hasPage: true, services: [] })));
  if (command === "get_application_runtime")
    return Response.json({
      ...applications.find((app) => app.id === payload.input.applicationId),
      uiError: invalid ? "模拟声明失效" : null,
    });
  if (command === "get_application_ui_document")
    return Response.json({
      script,
      // Each column paints its own background through the overlay, while its contents avoid the title bar.
      style: `${style}\n.sidebar, .reading-pane { padding-top: var(--mewvis-safe-area-top, 0px); }`,
    });
  if (command === "execute_application_ui_tool") {
    const { applicationId, toolName, arguments: args } = payload.input;
    if (applicationId === "@mewvis/application-projects" && toolName === "app_project_list")
      return Response.json({ value: { projects: [], defaultDirectory: "" }, content: [], meta: {} });
    if (!Object.hasOwn(tools, toolName)) throw new Error("未知工具");
    return Response.json({ value: tools[toolName](args), content: [], meta: {} });
  }
  throw new Error(`预览禁止原生调用：${command}`);
};

const sidebar = (
  <nav aria-label="应用侧栏" className="flex w-56 shrink-0 flex-col gap-4 overflow-y-auto border-r p-4 pt-12">
    <NavLink to="/apps">应用列表</NavLink>
    {applications.map((application) => (
      <NavLink key={application.id} to={`/apps/${encodeURIComponent(application.id)}`}>
        {application.name}
      </NavLink>
    ))}
    <NavLink to="/home">其他页面</NavLink>
    <button
      onClick={() => {
        invalid = true;
        void usePluginCatalogStore.getState().refresh();
      }}
    >
      模拟应用声明失效
    </button>
  </nav>
);
createRoot(document.getElementById("root")).render(
  <MemoryRouter initialEntries={[`/apps/${encodeURIComponent(applications[0].id)}`]}>
    <AppWorkspace sidebar={sidebar}>
      <Routes>
        <Route path="/apps" element={<ApplicationUiPage />} />
        <Route path="/apps/:applicationId" element={<ApplicationRunPage />} />
        <Route path="/home" element={<div>其他应用页面</div>} />
      </Routes>
    </AppWorkspace>
  </MemoryRouter>,
);
