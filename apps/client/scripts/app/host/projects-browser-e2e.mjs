import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { startServer } from "../../../../server/dist/server.js";

const playwright = await import(process.env.MEWVIS_PLAYWRIGHT_MODULE ?? "playwright");
const customGuide = "本应用采用专属记账规则";

// Exercise real Chat, tool authorization and the project compiler without a provider key.
const localModel = async () => {
  let projectId;
  const calls = [];
  const server = createHttpServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    const prior = body.messages.filter((message) => message.role === "tool");
    const messages = JSON.stringify(body.messages);
    calls.push({
      names: (body.tools ?? []).map((tool) => tool.function.name),
      prior,
      authoring: messages.includes("只处理当前 workspaceId"),
      commonGuide: messages.includes("# Mewvis 应用开发规范"),
      customGuide: messages.includes(customGuide),
    });
    const step = [
      ["app_project_read_project", {}],
      ["app_project_reference", { topic: "component", query: "Button" }],
      ["app_project_search", { query: "清单还是空的" }],
      ["app_project_write_file", { path: "main/check.ts", content: "export const tag = 41;", baseRevision: 0 }],
      ["app_project_edit_file", { path: "main/check.ts", before: "41", after: "42", baseRevision: 1 }],
      ["app_project_build", {}],
    ][calls.length - 1];
    const base = {
      id: randomUUID(),
      object: "chat.completion.chunk",
      created: Math.floor(Date.now() / 1000),
      model: body.model,
    };
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
    const emit = (delta, finish_reason = null) =>
      res.write("data: " + JSON.stringify({ ...base, choices: [{ index: 0, delta, finish_reason }] }) + "\n\n");
    emit({ role: "assistant", content: "" });
    if (step)
      emit({
        tool_calls: [
          {
            index: 0,
            id: "project_" + calls.length,
            type: "function",
            function: {
              name: step[0],
              arguments: JSON.stringify(
                step[0] === "app_project_reference" ? step[1] : { workspaceId: projectId, ...step[1] },
              ),
            },
          },
        ],
      });
    else emit({ content: "项目检查完成。" });
    emit({}, step ? "tool_calls" : "stop");
    res.end("data: [DONE]\n\n");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    calls,
    setProject(id) {
      projectId = id;
    },
    endpoint: `http://127.0.0.1:${server.address().port}/v1`,
    close() {
      server.closeAllConnections();
      server.close();
    },
  };
};

const counterSource = `import { useEffect,useState } from "react";
import { getApplicationDataClient } from "@mewvis/plugin-sdk/data";
const {storage}=getApplicationDataClient();
export default function App(){
  const [count,set]=useState(-1);
  useEffect(()=>{storage.getItem("count").then(n=>set(Number(n)||0))},[]);
  return <main><h1>第一版</h1><div>{count}</div><button onClick={async()=>{
    await storage.setItem("count",count+1);
    set(count+1);
  }}>增加</button></main>;
}`;

for (const engine of (process.env.MEWVIS_VIEW_TEST_BROWSERS ?? "chromium").split(",")) {
  test(`${engine} 应用浏览、项目创作、版本和运行`, { timeout: 150000 }, async (t) => {
    const token = randomUUID() + randomUUID();
    const root = await realpath(await mkdtemp(join(tmpdir(), "mewvis-app-projects-")));
    const folder = join(root, "项目");
    const model = await localModel();
    let backend, vite, browser;
    t.after(async () => {
      await browser?.close();
      await vite?.close();
      await backend?.close();
      model.close();
      await rm(root, { recursive: true, force: true });
    });
    await mkdir(folder);
    backend = await startServer({
      port: 0,
      token,
      runtime: {
        dataDir: join(root, "data"),
        cliPath: fileURLToPath(new URL("../../../../agent-runtime/dist/cli.js", import.meta.url)),
        env: { ...process.env, AGENT_RUNTIME_PROFILE_ID: "default", HOME: root, USERPROFILE: root },
      },
    });
    const invoke = async (command, input) => {
      const response = await fetch(backend.url + "/api/commands/" + command, {
        method: "POST",
        headers: { authorization: "Bearer " + token, "content-type": "application/json" },
        body: JSON.stringify({ input }),
      });
      assert.equal(response.status, 200, command);
      return response.json();
    };
    const projects = async () =>
      (
        await invoke("execute_application_ui_tool", {
          applicationId: "@mewvis/application-projects",
          toolName: "app_project_list",
          arguments: {},
        })
      ).value.projects;
    await invoke("save_llm_settings", {
      providers: [
        {
          name: "本地测试",
          provider: "custom",
          apiEndpoint: model.endpoint,
          apiFormat: "openai-completions",
          apiKey: "local-test-only",
          isDefault: true,
          models: [{ modelId: "local", modelName: "离线测试模型", isOneMillionContext: false }],
        },
      ],
    });
    vite = await createServer({
      configFile: fileURLToPath(new URL("../../../vite.config.ts", import.meta.url)),
      server: {
        host: "127.0.0.1",
        port: 0,
        strictPort: false,
        hmr: false,
        proxy: {
          "/api": {
            target: backend.url,
            changeOrigin: true,
            headers: { authorization: "Bearer " + token },
            configure(proxy) {
              proxy.on("proxyReq", (request) => {
                request.removeHeader("origin");
                request.removeHeader("referer");
              });
            },
          },
        },
      },
    });
    await vite.listen();
    const executablePath = process.env[`MEWVIS_VIEW_TEST_${engine.toUpperCase()}_EXECUTABLE`];
    browser = await playwright[engine].launch({ headless: true, executablePath });
    const page = await browser.newPage({ viewport: { width: 1280, height: 810 } });
    const errors = [];
    page.setDefaultTimeout(20000);
    page.on("pageerror", (error) => errors.push(error.message));
    const btn = (name, scope = page) => scope.getByRole("button", { name, exact: true });
    const menu = (name) => page.getByRole("menuitem", { name, exact: true });
    const dialog = page.getByRole("dialog");
    const card = btn("打开 随手记");
    const imageReady = async (locator, source) => {
      await locator.waitFor({ state: "attached" });
      const handle = await locator.elementHandle();
      await page.waitForFunction(
        ({ node, url }) => node.getAttribute("src") === url && node.complete && node.naturalWidth > 0,
        { node: handle, url: source },
      );
    };
    const projectImage = async (ref) => {
      assert.match(ref, /^\.\/assets\/(icon|cover)-[a-f0-9]+\.(svg|png|webp|jpg)$/);
      const mime = { svg: "svg+xml", png: "png", jpg: "jpeg", webp: "webp" }[ref.split(".").pop()];
      return "data:image/" + mime + ";base64," + (await readFile(join(folder, ref))).toString("base64");
    };
    const upload = async (kind, color) => {
      await btn("选择应用" + kind).click();
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="320"><rect width="600" height="320" fill="${color}"/></svg>`;
      const chooser = page.waitForEvent("filechooser");
      await btn("上传" + kind).click();
      await (await chooser).setFiles({ name: "新图片.svg", mimeType: "image/svg+xml", buffer: Buffer.from(svg) });
      const image = btn("选择应用" + kind).locator('img[src^="data:image/png;base64,"]');
      await image.waitFor();
      return image.getAttribute("src");
    };
    const first = page.locator(".launcher-title").first();
    const frame = page.frameLocator(".wk-view iframe");
    const visible = (text) =>
      frame
        .getByText(text, { exact: true })
        .waitFor()
        .catch(async (error) => {
          t.diagnostic("编辑器：" + (await page.locator("body").innerText()).slice(-650));
          for (const child of page.frames().slice(1))
            t.diagnostic(
              "应用预览：" +
                (
                  await child
                    .locator("body")
                    .innerText({ timeout: 1200 })
                    .catch(() => "未挂载")
                ).slice(0, 350),
            );
          t.diagnostic("模型请求 " + model.calls.length);
          t.diagnostic(errors.join("; ").slice(0, 500));
          throw error;
        });
    const exit = () => page.getByRole("link", { name: "退出应用，返回应用列表" }).click();
    const openEditor = async () => {
      await card.hover();
      await btn("随手记 的更多操作").click();
      assert.deepEqual(await page.getByRole("menuitem").allTextContents(), ["打开项目", "详情与权限"]);
      await menu("打开项目").click();
      await page.locator(".wk-editor").waitFor();
    };
    let selectedFolder = folder;
    await page.route("**/api/commands/open_system_dialog", (route) => route.fulfill({ json: selectedFolder }));
    const calls = [];
    page.on("request", (req) => {
      if (req.url().includes("/api/commands/")) calls.push(req.url().split("/").pop());
    });
    await page.goto(vite.resolvedUrls.local[0] + "#/apps", { waitUntil: "domcontentloaded" });
    await btn("打开 应用工坊").waitFor();
    assert.deepEqual(await page.locator(".launcher-nav .launcher-tab").allTextContents(), [
      "首页",
      "应用库",
      "我的应用",
    ]);
    assert.equal(await btn("打开 应用项目").count(), 0);
    assert.ok(calls.includes("list_plugins"));
    assert.ok(!calls.includes("get_application_runtime"));
    const navigate = (hash) =>
      page.evaluate((value) => {
        window.location.hash = value;
      }, hash);
    const toggle = (label) => page.getByRole("switch", { name: label + " 故事工坊", exact: true });
    const other = btn("打开 故事工坊");
    await navigate("#/extensions");
    await toggle("停用").click();
    await toggle("启用").waitFor();
    await navigate("#/apps");
    await btn("打开 应用工坊").waitFor();
    await other.waitFor({ state: "detached" });
    await navigate("#/extensions");
    await toggle("启用").click();
    await toggle("停用").waitFor();
    await navigate("#/apps");
    await other.waitFor();
    assert.equal(calls.filter((name) => name === "configure_plugin").length, 2);
    // A second client can change the registry without navigating or refreshing this launcher.
    await invoke("configure_plugin", { id: "@mewvis/story", enabled: false });
    await other.waitFor({ state: "detached" });
    await invoke("configure_plugin", { id: "@mewvis/story", enabled: true });
    await other.waitFor();
    assert.ok(!calls.includes("get_application_runtime"));
    await other.click({ button: "right" });
    await menu("移到首位").click();
    assert.equal(await first.textContent(), "故事工坊");
    await other.hover();
    await btn("从首页移除 故事工坊").click();
    await btn("撤销").click();
    await other.dragTo(btn("打开 应用工坊"));
    assert.equal(await first.textContent(), "应用工坊");
    await btn("应用库").click();
    await page.locator(".is-gallery").waitFor();
    for (const kind of ["icon", "cover"]) {
      const source = await invoke("get_application_" + kind, { applicationId: "@mewvis/story" });
      assert.ok(source?.startsWith("data:image/svg+xml;base64,"));
      await imageReady(
        other.locator(kind === "icon" ? ".launcher-caption .launcher-icon > img" : ".launcher-cover > img"),
        source,
      );
    }
    await btn("打开 设计系统").hover();
    await btn("设计系统 的详情与权限").click();
    await dialog.locator('[aria-label="宿主能力"]').waitFor();
    assert.equal(await btn("工具授权", dialog).count(), 0);
    assert.equal(await btn("保存授权", dialog).count(), 0);
    await btn("完成", dialog).click();
    await dialog.waitFor({ state: "hidden" });
    const search = page.getByLabel("搜索应用", { exact: true });
    await search.fill("故事");
    assert.equal(await page.locator(".launcher-card").count(), 1);
    await btn("网格视图").click();
    await btn("我的应用").click();
    assert.equal(await search.inputValue(), "");
    await btn("应用库").click();
    assert.equal(await search.inputValue(), "故事");
    await btn("清空搜索").click();
    await btn("画廊视图").click();
    await page.setViewportSize({ width: 630, height: 590 });
    const results = page.locator(".launcher-results");
    await results.evaluate((el) => {
      el.scrollTop = 190;
      el.dispatchEvent(new Event("scroll"));
    });
    await btn("我的应用").click();
    await btn("应用库").click();
    assert.ok(await results.evaluate((el) => el.scrollTop >= 185));
    for (const width of [390, 615, 820, 1050, 1350]) {
      await page.setViewportSize({ width, height: 740 });
      const overflow = await page
        .locator(".launcher-header,.launcher-nav,.launcher-results")
        .evaluateAll((els) => els.some((el) => el.scrollWidth > el.clientWidth + 1));
      assert.equal(overflow, false, `${width}px`);
    }
    const choose = async () => {
      await btn("创建应用").click();
      await btn("选择文件夹").click();
    };
    const tools = "**/api/commands/execute_application_ui_tool";
    const interruptPresets = async (route) => {
      if (route.request().postDataJSON().input.toolName !== "app_project_image_presets") return route.continue();
      await route.fulfill({ status: 400, json: { error: { code: "TEST", message: "模拟预设加载失败" } } });
    };
    await page.route(tools, interruptPresets);
    await choose();
    await page.getByText("将在这个空文件夹中创建应用。").waitFor();
    await btn("选择应用图标").click();
    await btn("重试", dialog).waitFor();
    await page.unroute(tools, interruptPresets);
    await btn("重试", dialog).click();
    await btn("笔记图标").waitFor();
    await btn("取消").click();
    assert.equal((await projects()).length, 0);
    await choose();
    await page.getByText("将在这个空文件夹中创建应用。").waitFor();
    await page.locator("input[name=appname]").fill("随手记");
    await btn("选择应用图标").click();
    await btn("笔记图标").click();
    await btn("选择应用封面").click();
    await page.setViewportSize({ width: 390, height: 650 });
    await btn("海浪封面").waitFor();
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await btn("海浪封面").click();
    await page.setViewportSize({ width: 1350, height: 740 });
    const note = await btn("选择应用图标").locator("img").getAttribute("src");
    const tide = await btn("选择应用封面").locator("img").getAttribute("src");
    assert.equal(await dialog.getByRole("radio", { name: "数据管理" }).isChecked(), true);
    await btn("创建并编辑").click();
    await visible("随手记");
    const initial = (await projects())[0];
    assert.deepEqual(initial.manifest.permissions, ["application-data"]);
    const task = "测试应用独立存储";
    await frame.getByRole("button", { name: "添加待办" }).click();
    await frame.getByLabel("待办内容").fill(task);
    await frame.getByRole("button", { name: "保存", exact: true }).click();
    await visible(task);
    await frame.getByRole("checkbox", { name: task }).click();
    await visible("待完成 0 · 已完成 1");
    await frame.getByRole("radio", { name: "待完成" }).check({ force: true });
    await visible("没有符合条件的待办");
    await frame.getByRole("radio", { name: "全部" }).check({ force: true });
    await visible(task);
    await frame.getByRole("button", { name: "添加待办" }).click();
    await frame.getByLabel("待办内容").fill("待处理样例");
    await frame.getByLabel("待办内容").press("Enter");
    await visible("待处理样例");
    const searchTasks = frame.getByLabel("搜索待办");
    await searchTasks.fill("样例");
    assert.equal(await frame.getByRole("listitem").count(), 1);
    await frame.getByRole("button", { name: "编辑" }).click();
    await frame.getByLabel("待办内容").fill("已修改的样例");
    await frame.getByRole("button", { name: "保存", exact: true }).click();
    await visible("已修改的样例");
    await frame.getByRole("button", { name: "编辑" }).click();
    await frame.getByRole("button", { name: "删除" }).click();
    await visible("没有符合条件的待办");
    await searchTasks.clear();
    await visible(task);
    assert.ok(note === (await projectImage(initial.icon)));
    assert.ok(tide === (await projectImage(initial.cover)));
    await imageReady(btn("更换图标和封面").locator("img"), note);
    await btn("更换图标和封面").click();
    await btn("选择应用封面").click();
    await page
      .getByLabel("上传封面文件")
      .setInputFiles({ name: "bad.png", mimeType: "image/png", buffer: Buffer.from("invalid") });
    await dialog.getByRole("alert").waitFor();
    await btn("取消").click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal((await projects())[0].cover, initial.cover);
    model.setProject(initial.id);
    const send = async (text) => {
      await page.getByLabel("描述应用需求").fill(text);
      await btn("发送需求").click();
      await page
        .getByText("项目检查完成。", { exact: true })
        .first()
        .waitFor()
        .catch(async (error) => {
          t.diagnostic(
            `模型收到 ${model.calls.length} 个请求，编辑器显示 ${(await page.locator(".wk-editor").innerText()).slice(-420)}`,
          );
          throw error;
        });
      await btn("发送需求").waitFor();
    };
    await send("检查第一个项目");
    assert.equal(await readFile(join(folder, "main/check.ts"), "utf8"), "export const tag = 42;");
    assert.equal(model.calls[0].authoring, true);
    assert.equal(model.calls[0].commonGuide, true);
    assert.equal(model.calls[0].customGuide, false);
    assert.deepEqual(model.calls[0].names.sort(), [
      "app_project_build",
      "app_project_delete_file",
      "app_project_edit_file",
      "app_project_read_file",
      "app_project_read_project",
      "app_project_reference",
      "app_project_search",
      "app_project_write_file",
    ]);
    const toolResults = model.calls.at(-1).prior;
    assert.ok(toolResults.some((result) => result.content.includes("design-system/components/ui/button")));
    assert.ok(toolResults.some((result) => result.content.includes('"matches"')));
    assert.ok(toolResults.some((result) => result.content.includes('"ok":true')));
    assert.ok(!JSON.stringify(toolResults).includes(folder));
    await btn("新建会话").click();
    await page.getByText("项目检查完成。", { exact: true }).waitFor({ state: "hidden" });
    await send("检查第二段会话");
    await btn("会话历史").click();
    await page.getByRole("menuitem").nth(1).click();
    await page.getByText("检查第一个项目", { exact: true }).first().waitFor();
    await btn("返回应用").click();
    await btn("打开项目 随手记").waitFor();
    await imageReady(btn("打开项目 随手记").locator(".launcher-cover > img"), tide);
    assert.equal(await page.locator(".launcher-pin").count(), 0);
    await btn("应用库").click();
    assert.equal(await card.count(), 0);
    await choose();
    await btn("打开项目", dialog).waitFor();
    assert.equal(await dialog.getByText("应用模板").count(), 0);
    await btn("打开项目", dialog).click();
    await visible("随手记");
    await visible(task);
    assert.equal((await projects()).length, 1);
    await btn("分屏").click();
    await btn("收起 AI 助手").click();
    const code = page.getByLabel("编辑 main/App.tsx", { exact: true });
    await code.fill("export default <");
    await btn("保存到应用库").click();
    await btn("保存", dialog).click();
    await page.locator(".wk-diagnostics").waitFor();
    assert.equal((await projects())[0].savedVersionId, null);
    const writes = "**/api/commands/execute_application_ui_tool";
    const interruptWrite = async (route) => {
      if (route.request().postDataJSON().input.toolName !== "app_project_write_file") return route.continue();
      await route.fulfill({ status: 400, json: { error: { code: "TEST", message: "模拟写入中断" } } });
    };
    await page.route(writes, interruptWrite);
    await code.fill(counterSource);
    await btn("保存失败，点击重试").waitFor();
    assert.equal(await code.inputValue(), counterSource);
    await page.unroute(writes, interruptWrite);
    await btn("保存失败，点击重试").click();
    await page.getByText("项目已保存", { exact: true }).waitFor();
    assert.equal(await readFile(join(folder, "main/App.tsx"), "utf8"), counterSource);
    await btn("更新预览").click();
    await visible("第一版");
    await visible("0");
    await frame.getByText("增加").click();
    await visible("1");
    await btn("保存到应用库").click();
    await page.getByText("同时添加到首页", { exact: true }).click();
    await btn("保存", dialog).click();
    await dialog.waitFor({ state: "hidden" });
    await btn("返回应用").click();
    await card.click();
    await visible("0");
    await frame.getByText("增加").click();
    await visible("1");
    await frame.getByText("增加").click();
    await visible("2");
    await exit();
    await openEditor();
    await visible("1");
    await btn("代码").click();
    // Keep the first autosave in flight while editing again and navigating back.
    const gate = Promise.withResolvers();
    const delaySave = async (route) => {
      if (route.request().postDataJSON().input.toolName === "app_project_write_file") await gate.promise;
      await route.continue();
    };
    await page.route(writes, delaySave);
    const started = page.waitForRequest(
      (request) =>
        request.url().endsWith("execute_application_ui_tool") &&
        request.postDataJSON().input.toolName === "app_project_write_file",
    );
    await code.fill(counterSource.replace("第一版", "修改中"));
    await started;
    await code.fill(counterSource.replace("第一版", "第二版"));
    await btn("返回应用").click();
    gate.resolve();
    await page.unroute(writes, delaySave);
    await card.click();
    await visible("第一版");
    await visible("2");
    await exit();
    await openEditor();
    await visible("第二版");
    await btn("版本管理").click();
    await btn("创建新版本").click();
    await btn("确认创建").click();
    await page.locator(".wk-version-row.is-current").getByText("版本 2", { exact: true }).waitFor();
    await btn("切换").click();
    await btn("确认切换").click();
    await visible("第一版");
    await btn("返回应用").click();
    await btn("首页").click();
    assert.equal(await first.textContent(), "随手记");
    await page.reload();
    await card.waitFor();
    assert.equal(await first.textContent(), "随手记");
    await card.click();
    await visible("2");
    await page.reload();
    await visible("2");
    await exit();
    await btn("我的应用").click();
    await card.click({ button: "right" });
    await menu("详情与权限").click();
    await page.getByText(folder, { exact: true }).waitFor();
    await btn("更换图标和封面").click();
    const previous = (await projects())[0];
    const iconUrl = await upload("图标", "#3476ce");
    const coverUrl = await upload("封面", "#ef8063");
    await btn("保存", dialog).click();
    await dialog.waitFor({ state: "hidden" });
    const updated = (await projects())[0];
    assert.ok(iconUrl === (await projectImage(updated.icon)));
    assert.ok(coverUrl === (await projectImage(updated.cover)));
    assert.equal(previous.savedVersionId, updated.savedVersionId);
    assert.equal(previous.revision + 1, updated.revision);
    await imageReady(card.locator(".launcher-caption .launcher-icon > img"), iconUrl);
    await imageReady(card.locator(".launcher-cover > img"), coverUrl);
    await page.reload();
    await imageReady(card.locator(".launcher-caption .launcher-icon > img"), iconUrl);
    await btn("应用库").click();
    await imageReady(card.locator(".launcher-cover > img"), coverUrl);
    await card.click();
    await visible("2");
    await exit();
    await btn("我的应用").click();
    await openEditor();
    await imageReady(btn("更换图标和封面").locator("img"), iconUrl);
    await btn("更换图标和封面").click();
    await btn("选择应用封面").click();
    await btn("星轨封面").click();
    await btn("保存", dialog).click();
    await dialog.waitFor({ state: "hidden" });
    const afterEdit = (await projects())[0];
    assert.equal(afterEdit.icon, updated.icon);
    assert.notEqual(afterEdit.cover, updated.cover);
    await btn("返回应用").click();
    await imageReady(card.locator(".launcher-cover > img"), await projectImage(afterEdit.cover));
    selectedFolder = join(root, "对话项目");
    await mkdir(selectedFolder);
    await choose();
    await dialog.locator("input[name=appname]").fill("对话项目");
    await dialog.getByText("AI 对话", { exact: true }).click();
    await btn("创建并编辑").click();
    await visible("今天想聊点什么？");
    const chat = (await projects()).find((project) => project.name === "对话项目");
    assert.deepEqual(chat.manifest.permissions, ["chat", "application-workspaces"]);
    assert.equal(chat.template, "chat");
    await frame.getByRole("button", { name: "新建对话" }).click();
    await frame.getByLabel("对话内容").fill("仅在预览中收到这条消息");
    await frame.getByRole("button", { name: "发送消息" }).click();
    await visible("项目检查完成。");
    assert.deepEqual(model.calls.at(-1).names, []);
    assert.equal(model.calls.at(-1).authoring, false);
    assert.equal(model.calls.at(-1).commonGuide, false);
    assert.equal(model.calls.at(-1).customGuide, false);
    await btn("更新预览").click();
    await page.getByText("应用预览已更新。").first().waitFor();
    await visible("仅在预览中收到这条消息");
    await frame.getByRole("button", { name: "历史对话" }).click();
    await frame.getByRole("menuitem").first().waitFor();
    assert.equal(await frame.getByRole("menuitem").count(), 1);
    await page.keyboard.press("Escape");
    await btn("保存到应用库").click();
    await btn("保存", dialog).click();
    await dialog.waitFor({ state: "hidden" });
    await btn("返回应用").click();
    await btn("打开 对话项目").click();
    await visible("今天想聊点什么？");
    await frame.getByRole("button", { name: "新建对话" }).click();
    await frame.getByLabel("对话内容").click();
    await page.keyboard.insertText("正式运行会话");
    await frame.getByRole("button", { name: "发送消息" }).click();
    await visible("项目检查完成。");
    await page.reload();
    await visible("正式运行会话");
    assert.equal(await frame.getByText("仅在预览中收到这条消息").count(), 0);
    await exit();
    await btn("应用库").click();
    assert.equal(await btn("打开 对话项目").count(), 1);
    // A regular plugin-dev folder is opened in place and requires explicit consent.
    selectedFolder = join(root, "已有项目");
    await mkdir(join(selectedFolder, "main"), { recursive: true });
    const config =
      'import {defineConfig} from "@mewvis/plugin-dev"; export default defineConfig({displayName:"已有项目",app:{},permissions:["application-data"]});';
    const source = "export default () => <main>已接入现有项目</main>";
    await writeFile(join(selectedFolder, "plugin.config.ts"), config);
    await writeFile(
      join(selectedFolder, "package.json"),
      JSON.stringify({ name: "@example/existing", type: "module", version: "1.0.0" }),
    );
    await writeFile(join(selectedFolder, "tsconfig.json"), "{}");
    await writeFile(join(selectedFolder, "main/App.tsx"), source);
    await writeFile(join(selectedFolder, "AGENTS.md"), customGuide);
    await btn("我的应用").click();
    await choose();
    await btn("打开项目", dialog).waitFor();
    assert.equal(await dialog.getByText("应用模板").count(), 0);
    await btn("打开项目", dialog).click();
    await btn("允许并运行").waitFor();
    assert.equal(await page.locator(".wk-view iframe").count(), 0);
    await btn("允许并运行").click();
    await visible("已接入现有项目");
    assert.equal(await readFile(join(selectedFolder, "main/App.tsx"), "utf8"), source);
    await send("检查已有项目");
    assert.equal(model.calls.at(-1).commonGuide, true);
    assert.equal(model.calls.at(-1).customGuide, true);
    assert.equal(await readFile(join(selectedFolder, "AGENTS.md"), "utf8"), customGuide);
    await writeFile(
      join(selectedFolder, "plugin.config.ts"),
      config.replace('"application-data"', '"application-data","open-external"'),
    );
    await btn("更新预览").click();
    await btn("允许并运行").waitFor();
    assert.equal(await page.locator(".wk-view iframe").count(), 0);
    await btn("允许并运行").click();
    await visible("已接入现有项目");
    // The saved snapshot is private until the user publishes the reviewed package.
    await mkdir(join(selectedFolder, "plugin"));
    await writeFile(join(selectedFolder, "plugin/index.ts"), "export default {name:'@example/existing',apply(){}}");
    await writeFile(
      join(selectedFolder, "plugin.config.ts"),
      config
        .replace("app:{}", 'app:{},entry:"./plugin/index.ts"')
        .replace('"application-data"', '"application-data","open-external"'),
    );
    await btn("更新预览").click();
    await btn("保存到应用库").click();
    await btn("保存", dialog).click();
    await btn("发布插件").waitFor();
    const published = async () => (await invoke("list_plugins", {})).find((item) => item.id === "@example/existing");
    assert.equal(await published(), undefined);
    await btn("发布插件").click();
    await btn("信任并发布", dialog).click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal((await published()).trust, "reviewed");
    await btn("返回应用").click();
    await btn("应用库").click();
    await btn("打开 已有项目").waitFor();
    assert.equal(await btn("打开 已有项目").count(), 1);
    await btn("打开 已有项目").click();
    await page.frameLocator("iframe").getByText("已接入现有项目").waitFor();
    assert.deepEqual(errors, []);
  });
}
