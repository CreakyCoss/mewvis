import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { createServer } from "vite";
import { samples, groups } from "design-system/catalog";
import { sandboxDocument } from "./sandbox-fixture.mjs";

const playwright = await import(process.env.MEWVIS_PLAYWRIGHT_MODULE ?? "playwright");
const browsers = (process.env.MEWVIS_VIEW_TEST_BROWSERS ?? "chromium").split(",");
const root = new URL("../../../../plugins/builtins/design-system-lab/dist/mewvis/", import.meta.url);
// A settings form can use the picker without a Chat permission or the shared runtime.
const picker = await build({
  stdin: {
    contents: 'export { ModelSelector } from "design-system/components/ai-elements/model-selector";',
    resolveDir: fileURLToPath(new URL("../../", root)),
  },
  platform: "browser",
  format: "esm",
  bundle: true,
  write: false,
  metafile: true,
  external: ["react", "react-dom", "react/*", "react-dom/*"],
});
const modules = Object.keys(picker.metafile.inputs).map((name) => name.replaceAll("\\", "/"));
assert.ok(modules.some((name) => name.endsWith("ai-elements/model-selector.tsx")));
for (const name of modules) {
  assert.doesNotMatch(
    name,
    /packages\/plugin\/sdk\/|@mewvis\/plugin-sdk|chat-contracts|client\/src\/chat\/|\/lexical\/|@lexical\/|ai-elements\/(chat|prompt-input)\.tsx/,
  );
}
// Standalone development uses Vite's CSS importer. The real sandbox injects
// tokens.css itself, so a missing import can pass every packaged UI test.
const dev = await createServer({
  root: fileURLToPath(new URL("../../", root)),
  configFile: false,
  logLevel: "error",
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
});
try {
  const css = await dev.transformRequest("/main/styles.css?direct");
  assert.doesNotMatch(css.code, /url\(["']?\.\/files\/inter-/, "Vite resolves the theme font URLs");
  assert.match(css.code, /--radius-control\s*:/);
  assert.match(css.code, /--text-title-size\s*:/);
} finally {
  await dev.close();
}

const file = (path) => readFile(new URL(path, root), "utf8");
const manifest = JSON.parse(await file("package.json"));
const { permissions, ui } = manifest.mewvis;
assert.deepEqual(permissions, ["appearance.read"]);
assert.equal(ui.layout, "fullscreen");
assert.equal(ui.immersive, true);
// No chat stylesheet or transport: this is the same standalone bundle as the catalog entry.
const document = sandboxDocument({ style: await file(ui.style), script: await file(ui.entry) });
const channel = "mewvis-app-ui-v1";
const viewport = {
  fullscreen: true,
  immersive: true,
  safeArea: { top: 40, right: 88, left: 80, bottom: 0 },
};

async function mount(page) {
  await page.setContent(`<!doctype html><style>body{margin:0}iframe{border:0;width:100%;height:100vh;display:block}</style>
    <iframe name="lab" title="设计系统" sandbox="allow-scripts"></iframe>`);
  await page.evaluate(
    ({ channel, document: srcdoc, viewport }) => {
      const frame = document.querySelector("iframe");
      window.unexpected = [];
      window.send = (message) => frame.contentWindow.postMessage({ channel, ...message }, "*");
      window.addEventListener("message", ({ data, source }) => {
        if (source !== frame.contentWindow || data.channel !== channel) return;
        if (data.type === "application:ready") {
          window.send({ type: "host:init", host: { theme: "light", tools: [], viewport } });
        } else if (data.type === "host:clipboard-write") {
          if (window.denyClipboard) {
            window.send({ type: "host:result", id: data.id, error: "Clipboard denied" });
          } else {
            window.copied = data.text;
            window.send({ type: "host:result", id: data.id, result: null });
          }
        } else window.unexpected.push(data);
      });
      frame.srcdoc = srcdoc;
    },
    { channel, document, viewport },
  );
  const app = page.frame({ name: "lab" });
  await app.locator(".lab-root[data-window-controls]").waitFor();
  return app;
}

const button = (root, name) => root.getByRole("button", { name, exact: true });
const openTile = (app, id) => app.locator(`main [data-open="${id}"]`).click();
const categoriesIn = (app) => app.getByRole("group", { name: "组件", exact: true });
const style = (node, key) => node.evaluate((el, key) => getComputedStyle(el).getPropertyValue(key).trim(), key);
const choose = (app, name) => app.getByRole("radiogroup").getByText(name, { exact: true }).click();
const preset = (app) => app.getByRole("combobox", { name: "预览样式" });

async function checkPreviewTools(app) {
  const bar = app.getByRole("group", { name: "预览工具" });
  const chip = preset(app);
  assert.ok(await chip.locator(".lab-swatch").isVisible());
  assert.equal(await chip.locator("svg:visible").count(), 0, "the color swatch has no chevron");
  const rects = await bar.locator("button, .lab-tool-divider").evaluateAll((items) =>
    items.map((item) => {
      const { left, right, top, width, height } = item.getBoundingClientRect();
      return { left, right, width, height, center: top + height / 2, divider: item.tagName !== "BUTTON" };
    }),
  );
  assert.deepEqual(
    rects.filter((item) => item.divider),
    [rects[1], rects.at(-2)],
    "dividers flank the modes",
  );
  const minSize = (await app.evaluate(() => matchMedia("(pointer: coarse)").matches)) ? 44 : 24;
  for (const [index, item] of rects.entries()) {
    assert.ok(Math.abs(item.center - rects[0].center) < 1, "controls share one row");
    if (index) assert.ok(item.left >= rects[index - 1].right - 0.5, "controls do not overlap");
    if (item.divider) assert.ok(item.width === 1 && item.height > 0);
    else assert.ok(item.width >= minSize && item.height >= minSize);
  }
}

async function navigate(app, name) {
  const menu = button(app, "打开导航");
  if (await menu.isVisible()) await menu.click();
  const nav = app.getByRole("navigation", { name: "设计系统" });
  const target = button(nav, { 组件: "通用", 页面范例: "全部范例" }[name] ?? name);
  const group = name === "组件" || name === "页面范例" ? name : "设计基础";
  if (!(await target.isVisible())) await button(nav, group).click();
  await target.click();
  const main = app.getByRole("main", { name: name === "全部基础" ? "设计基础" : name, exact: true });
  await main.waitFor();
  await app.getByRole("heading", { level: 1 }).waitFor();
  assert.equal(await app.getByRole("dialog").count(), 0, name + " opens in the main pane");
}

async function checkBrowsing(page, app) {
  const nav = app.getByRole("navigation", { name: "设计系统", exact: true });
  const main = app.locator("main");
  const heading = (name) => main.getByRole("heading", { name, level: 1, exact: true }).waitFor();
  const history = app.getByRole("group", { name: "浏览历史" });
  assert.ok(await button(history, "后退").isDisabled());
  assert.ok(await button(history, "前进").isDisabled());
  assert.equal(await main.locator("[data-open]").count(), 13);
  await heading("设计总览");
  const folder = button(nav, "组件");
  const foundations = button(nav, "设计基础");
  await folder.click({ position: { x: 45, y: 17 } });
  assert.equal(await folder.getAttribute("aria-expanded"), "false");
  assert.equal(await button(nav, "通用").isVisible(), false);
  await folder.press("Space");
  await foundations.press("Enter");
  const patterns = button(nav, "页面范例");
  await patterns.click();
  for (const row of [foundations, folder, patterns]) {
    assert.equal(await row.getAttribute("aria-expanded"), "true");
  }
  await heading("设计总览");
  assert.ok(await button(history, "后退").isDisabled(), "independent toggles do not create navigation entries");
  const geometry = await nav.locator(".lab-nav-item").evaluateAll((items) =>
    items.map((item) => {
      const icon = item.querySelector(".lab-nav-icon svg").getBoundingClientRect();
      const range = document.createRange();
      const name = [...item.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
      range.selectNodeContents(name);
      return {
        iconX: icon.x + icon.width / 2,
        textX: range.getBoundingClientRect().x,
        iconSize: icon.width,
        sub: !!item.closest(".lab-children"),
      };
    }),
  );
  assert.ok(geometry.every((row) => row.iconX === geometry[0].iconX && row.textX === geometry[0].textX));
  assert.ok(geometry.every(({ iconSize, sub }) => iconSize === (sub ? 14 : 16)));
  assert.equal(
    await nav
      .locator(".lab-children")
      .evaluateAll((nodes) => nodes.every((node) => getComputedStyle(node).borderInlineStartWidth === "0px")),
    true,
  );
  await foundations.click();
  await patterns.click();
  await openTile(app, "switch");
  await heading("开关");
  const toggle = main.getByRole("switch", { name: "自动保存草稿" });
  await toggle.click();
  await main.getByText(/关闭后，需要手动保存草稿/).waitFor();
  await main.getByRole("checkbox", { name: /禁用/ }).click();
  assert.ok(await toggle.isDisabled());
  await button(main, "查看开关代码").click();
  assert.match(await main.locator(".library-code").innerText(), /disabled checked/);
  await button(main, "预览开关").click();
  assert.equal(await toggle.getAttribute("aria-checked"), "false");
  assert.ok(await toggle.isDisabled());
  assert.deepEqual(await main.locator(".lab-title").getByRole("button").allInnerTexts(), ["预览", "代码"]);
  await folder.click();
  await heading("开关");
  assert.ok(await button(nav, "输入与选择").isHidden());
  await page.keyboard.press("Alt+ArrowLeft");
  await heading("设计总览");
  await page.keyboard.press("Alt+ArrowRight");
  await heading("开关");
  assert.equal(await toggle.getAttribute("aria-checked"), "true");
  assert.ok(await toggle.isEnabled());
  await button(history, "后退").click();
  await openTile(app, "page-header");
  const action = button(main, "新建草稿");
  await action.click();
  await main.getByText("共 4 篇笔记").waitFor();
  const toolbar = main.getByRole("checkbox", { name: /工具栏/ });
  await toolbar.click();
  await main.getByText("共 16 篇笔记").waitFor();
  await button(main, "查看页头代码").click();
  const code = await main.locator(".library-code").innerText();
  assert.match(code, /actions=\{/);
  assert.doesNotMatch(code, /toolbar=\{/);
  await button(main, "预览页头").click();
  await toolbar.click();
  await main.getByText("共 4 篇笔记").waitFor();
  await button(app.getByRole("navigation", { name: "当前位置" }), "布局与页面结构").click();
  await heading("布局与页面结构");
  assert.ok(await button(history, "前进").isDisabled());
  const search = app.getByRole("searchbox", { name: "搜索全部" });
  for (const width of [630, 1366, 375, 1366]) {
    await page.setViewportSize({ width, height: 850 });
    await app.locator(width < 860 ? ".lab-toolbar .lab-search input" : ".lab-rail .lab-search input").waitFor();
    await main.focus();
    await page.keyboard.press("/");
    assert.ok(
      await search.evaluate((el) => el === document.activeElement),
      "slash focuses the visible search at " + width,
    );
  }
  await search.fill("自动保存");
  await search.dispatchEvent("keydown", { key: "Enter", isComposing: true, bubbles: true });
  await heading("搜索结果");
  await search.press("Enter");
  await heading("开关");
  await button(history, "后退").click();
  assert.equal(await search.inputValue(), "自动保存");
  await search.fill("色彩");
  await search.press("Enter");
  await heading("色彩");
  await search.fill("应用管理");
  await search.press("Enter");
  await heading("管理列表");
  await button(main, "定位组件").click();
  const parts = main.getByRole("group", { name: "选择要定位的组件" });
  const selected = main.locator("[data-inspected]");
  assert.ok((await selected.count()) > 0);
  await button(parts, "页头").click();
  assert.equal(await selected.first().getAttribute("data-slot"), "page-header");
  const row = main.locator('.pattern-frame [data-slot="switch"]').first();
  const checked = await row.getAttribute("aria-checked");
  const bounds = await row.boundingBox();
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await main.locator(".pattern-insight").getByText("Switch", { exact: true }).waitFor();
  assert.equal(await row.getAttribute("aria-checked"), checked);
  await button(main, "预览").click();
  assert.equal(await selected.count(), 0);
  await button(history, "后退").click();
  assert.equal(await search.inputValue(), "应用管理");
  await search.press("Escape");
  await heading("色彩");
  await navigate(app, "设计总览");
}

async function checkGalleryLayout(app) {
  const rail = await app.getByRole("navigation", { name: "设计系统" }).boundingBox();
  const categories = await categoriesIn(app).boundingBox();
  const main = await app.locator("main").boundingBox();
  assert.ok(categories.x >= rail.x && categories.x + categories.width <= rail.x + rail.width + 1);
  assert.ok(rail.x + rail.width <= main.x + 1);
  const boxes = await app.locator("main [data-component]").evaluateAll((articles) =>
    articles.map((article) => {
      const { x, y, width } = article.getBoundingClientRect();
      const surface = article.querySelector(".library-stage");
      const title = article.querySelector(".library-open");
      return { id: article.dataset.component, x, y, width, titleBelow: title.offsetTop >= surface.offsetHeight };
    }),
  );
  assert.equal(boxes[0].y, boxes[1].y);
  assert.ok(boxes[0].x + boxes[0].width < boxes[1].x, "the first two tiles share a row");
  assert.ok(
    boxes.every((box) => box.titleBelow),
    "captions are below the thumbnails",
  );
  assert.equal(boxes[2].y, boxes[0].y, "three columns at full desktop width");
  assert.ok(boxes.every((box) => Math.abs(box.width - boxes[0].width) < 1));
}

async function checkButtonStates(page, app) {
  const buttons = app.locator(".lab-buttons button");
  const paint = (button) =>
    button.evaluate((el) => {
      const style = getComputedStyle(el);
      return [style.backgroundColor, style.borderColor, style.color, style.boxShadow, style.scale];
    });
  const normal = await paint(buttons.first());
  const hover = [],
    pressed = [];
  for (const button of await buttons.all()) {
    await button.hover();
    hover.push(await paint(button));
    await page.mouse.down();
    pressed.push(await paint(button));
    await page.mouse.up();
  }
  assert.notDeepEqual(hover[0], normal);
  assert.notDeepEqual(hover[0], pressed[0]);
  await choose(app, "悬停");
  assert.deepEqual(await Promise.all((await buttons.all()).map(paint)), hover);
  await choose(app, "按下");
  assert.deepEqual(await Promise.all((await buttons.all()).map(paint)), pressed);
  const widths = () => buttons.evaluateAll((items) => items.map((item) => item.offsetWidth));
  const idle = await widths();
  await choose(app, "加载");
  assert.equal(await app.locator('.lab-buttons button[aria-busy="true"]:disabled').count(), idle.length);
  assert.deepEqual(await widths(), idle);
  for (const item of await buttons.all()) {
    const spinner = item.locator("svg:visible");
    assert.equal(await spinner.count(), 1);
    assert.equal(await style(spinner, "animation-name"), "none", "respects reduced motion");
  }
}

async function checkButtonLoading(app) {
  const create = button(app.locator(".library-canvas"), "新建知识库");
  const loading = app.getByRole("switch", { name: "加载中", exact: true });
  const disabled = app.getByRole("switch", { name: "禁用按钮" });
  const sizes = app.getByRole("radiogroup", { name: "按钮尺寸" });
  const kinds = app.getByRole("radiogroup", { name: "按钮内容" });
  for (const [size, kind] of [
    ["默认", "图文"],
    ["小", "文字"],
    ["迷你", "图文"],
    ["迷你", "图标"],
  ]) {
    await selectRadio(sizes, size);
    await selectRadio(kinds, kind);
    const width = await create.evaluate((el) => el.offsetWidth);
    const icon = create.locator("svg:visible");
    const iconWidth = kind === "文字" ? undefined : await style(icon, "width");
    await loading.click();
    assert.ok(await create.isDisabled());
    assert.equal(await create.getAttribute("aria-busy"), "true");
    assert.equal(await icon.count(), 1);
    if (iconWidth) assert.equal(await style(icon, "width"), iconWidth);
    assert.equal(await create.evaluate((el) => el.offsetWidth), width);
    await create.evaluate((el) => el.click());
    assert.equal(await app.getByText("已点击「新建知识库」").count(), 0);
    await disabled.click();
    await loading.click();
    assert.ok(await create.isDisabled(), "a separate disabled condition survives loading");
    await disabled.click();
    assert.ok(await create.isEnabled());
    assert.equal(await icon.count(), kind === "文字" ? 0 : 1);
  }
  const simulate = app.getByRole("switch", { name: "模拟保存失败" });
  assert.ok(
    await simulate.evaluate((el) => {
      const row = el.closest('[data-slot="settings-row"]');
      return row.scrollWidth <= row.clientWidth + 1;
    }),
    "the switch touch target fits inside its settings row",
  );
  await simulate.click();
  const save = button(app, "保存更改");
  const width = await save.evaluate((el) => el.offsetWidth);
  await save.click();
  const busy = button(app, "保存中");
  await busy.waitFor();
  assert.ok(await busy.isDisabled());
  assert.equal(await busy.evaluate((el) => el.offsetWidth), width);
  await button(app, "重试").click();
  await button(app, "已保存").waitFor();
}

async function checkGallery(page, app) {
  const example = (id) => app.locator(`[data-component="${id}"]`);
  const search = app.getByRole("searchbox", { name: "搜索全部" });
  assert.equal(
    await app.locator("main").evaluate((el) => el.scrollTop),
    0,
    "examples do not scroll the gallery on mount",
  );
  const categories = categoriesIn(app);
  await app.getByRole("heading", { name: "通用", level: 1 }).waitFor();
  assert.equal(
    await app.locator("[data-component]").count(),
    groups.find((group) => group.title === "通用").items.length,
  );
  await checkGalleryLayout(app);
  await openTile(app, "button-group");
  await button(app, "后一天").click();
  assert.notEqual(await button(app, "回到今天").innerText(), "今天");
  await button(app, "回到今天").click();
  await button(app, "后退").click();
  await openTile(app, "toggle");
  await button(app, "收藏笔记").click();
  assert.equal(await button(app, "收藏笔记").getAttribute("aria-pressed"), "true");
  await button(app, "后退").click();
  assert.equal(await button(categories, "通用").getAttribute("aria-current"), "page");
  assert.equal(await app.locator(".library-grid pre").count(), 0);
  assert.equal(await button(app, "查看按钮代码").count(), 0, "the gallery only shows the preview and title");
  assert.equal(await app.getByRole("button", { name: /^(画廊|列表)$/ }).count(), 0);
  await openTile(app, "button");
  await button(app, "查看按钮代码").click();
  await example("button").locator("pre").waitFor();
  await button(app, "后退").click();
  assert.equal(await app.locator('[data-view="gallery"]').count(), 1);
  await page.keyboard.press("/");
  assert.ok(await search.evaluate((el) => el === document.activeElement));
  await search.fill("SearchInput");
  await search.press("Enter");
  await app.getByRole("heading", { name: "搜索框", exact: true }).waitFor();
  assert.equal(await app.getByText(/^(相关组件|设计依据|使用此组件的页面|业务示例)$/).count(), 0);
  const projects = app.getByRole("searchbox", { name: "搜索项目" });
  await projects.fill("手册");
  await app.getByText("设计手册", { exact: true }).waitFor();
  await button(app, "后退").click();
  assert.equal(await search.inputValue(), "SearchInput");
  await button(app, "清空搜索框").click();
  await button(categories, "输入与选择").click();
  await openTile(app, "date-picker");
  await button(app, "截止日期").click();
  const calendar = app.locator('[data-slot="popover-content"] [data-slot="calendar"]');
  await calendar.waitFor();
  await calendar.locator("button[data-day]").first().click();
  await calendar.waitFor({ state: "detached" });
  await button(app, "后退").click();
  await button(app, "查看日历详情").click();
  await app.locator('.library-stage [data-slot="calendar"]').waitFor();
  await button(app, "后退").click();
  await button(categories, "全部组件").click();
  const ids = await app.locator("[data-component]").evaluateAll((items) => items.map((el) => el.dataset.component));
  assert.deepEqual(ids.sort(), samples.map(({ id }) => id).sort());
  const openLast = button(app, "查看" + samples.at(-1).title + "详情");
  await openLast.scrollIntoViewIfNeeded();
  await app.locator(`[data-component="${samples.at(-1).id}"] .library-thumbnail > :first-child`).waitFor();
  const top = await app.locator("main").evaluate((el) => el.scrollTop);
  assert.ok(top > 0);
  await openLast.click();
  await button(app, "后退").click();
  assert.equal(await app.locator("main").evaluate((el) => el.scrollTop), top);
  assert.ok(await openLast.evaluate((el) => el === document.activeElement));
  await search.fill("AppearanceScope");
  await openTile(app, "appearance-scope");
  await button(app, "切换局部外观").click();
  await app.getByText("陶土 · 浅色").waitFor();
  assert.equal(await style(button(app, "切换局部外观"), "color-scheme"), "light");
  assert.equal(await style(search, "color-scheme"), "dark");
  await search.fill("命令面板");
  await openTile(app, "command");
  await button(app, "查找命令").click();
  const command = app.getByRole("dialog", { name: "命令面板" }).getByRole("combobox");
  await command.fill("查找笔记");
  await command.press("Enter");
  await example("command").getByText("已选择「查找笔记」").waitFor();
  await search.fill("Alert Dialog");
  assert.equal(await app.locator("[data-component]").count(), 1);
  await openTile(app, "alert-dialog");
  await button(app, "移除示例").click();
  const confirm = app.getByRole("alertdialog");
  assert.equal(await style(confirm, "--primary"), "#85baff");
  await button(confirm, "确认移除").click();
  await button(app, "撤销移除").click();
  await search.fill("按钮组");
  const zoom = example("button-group");
  await button(zoom, "查看按钮组详情").click();
  await button(zoom, "放大").click();
  await zoom.getByText("110%", { exact: true }).waitFor();
  await button(zoom, "查看按钮组代码").click();
  const code = await zoom.locator("pre").innerText();
  assert.match(code, /design-system\/components\/ui\/button-group/);
  await button(zoom, "复制按钮组代码").click();
  await page.waitForFunction((text) => window.copied === text, code);
  await button(zoom, "预览按钮组").click();
  await zoom.getByText("110%", { exact: true }).waitFor();
  await button(zoom, "缩小").click();
  await zoom.getByText("100%", { exact: true }).waitFor();
  await button(app, "后退").click();
  assert.equal(await search.inputValue(), "按钮组");
  await search.fill("未知控件");
  const noResults = app.locator('[data-slot="empty"]');
  await noResults.getByRole("status").getByText("没有匹配项").waitFor();
  await button(app, "清空搜索").click();
  await button(categories, "反馈").click();
  assert.equal(await example("button").count(), 0);
  await openTile(app, "progress");
  const progress = example("progress").getByRole("progressbar");
  await button(example("progress"), "+20%").click();
  assert.equal(await progress.getAttribute("aria-valuenow"), "80");
  await button(categories, "全部组件").click();
  await search.fill("滑块");
  await openTile(app, "slider");
  await app.getByRole("slider", { name: "缩放比例" }).press("ArrowRight");
  await example("slider").getByText("85%", { exact: true }).waitFor();
  await search.fill("combobox");
  await openTile(app, "combobox");
  await example("combobox").getByRole("combobox").fill("摄影");
  const option = app.getByRole("option", { name: "摄影素材" });
  assert.equal(await style(option, "--primary"), "#85baff");
  await option.click();
  await search.fill("浮层");
  for (const [id, label, selector] of [
    ["popover", "查看标签", "popover-content"],
    ["sheet", "打开侧栏", "sheet-content"],
    ["drawer", "分享笔记", "drawer-content"],
  ]) {
    await openTile(app, id);
    await button(example(id), label).click();
    const panel = app.locator(`[data-slot="${selector}"]`);
    await panel.waitFor();
    assert.equal(await style(panel, "--primary"), "#85baff");
    await page.keyboard.press("Escape");
    await panel.waitFor({ state: "detached" });
    await button(app, "后退").click();
  }
  await button(app, "清空搜索框").click();
  await button(categories, "通用").click();
  await button(app, "查看按钮详情").click();
}

async function checkFamilyExamples(page, app) {
  const search = app.getByRole("searchbox", { name: "搜索全部" });
  const main = app.locator("main");
  const stage = main.locator(".library-stage");
  const open = async (term, scene) => {
    await search.fill(term);
    await search.press("Enter");
    await main.locator('[data-scene="' + scene + '"]').waitFor();
  };
  const focused = (control) => control.evaluate((el) => el === document.activeElement);
  const invalid = async (control, message) => {
    const descriptions = await control.evaluate((el) =>
      el
        .getAttribute("aria-describedby")
        .split(/\s+/)
        .map((id) => document.getElementById(id).textContent),
    );
    assert.ok(descriptions.includes(message), message);
    assert.equal(await control.getAttribute("aria-invalid"), "true");
  };

  await open("FieldSet", "field-groups");
  await button(main, "查看表单字段代码").click();
  const expected = samples.find(({ id }) => id === "field").examples.find(({ id }) => id === "field-groups").code;
  assert.equal(await main.locator("pre code").textContent(), expected);
  await button(main, "复制表单字段代码").click();
  await page.waitForFunction((text) => window.copied === text, expected);
  await button(main, "布局方向").click();
  assert.match(await main.locator("pre code").textContent(), /orientation/);
  await button(app, "后退").click();
  assert.equal(await search.inputValue(), "FieldSet", "scenes stay on the same detail page");
  await button(app, "前进").click();
  await main.locator('[data-scene="field-layout"]').waitFor();

  await open("编辑表单", "model-form");
  const name = stage.getByRole("textbox", { name: /显示名称/ });
  const limit = stage.getByRole("spinbutton", { name: /上下文长度/ });
  const output = stage.getByRole("spinbutton", { name: /输出上限/ });
  const save = button(stage, "保存修改");
  assert.ok(
    await stage.locator('[data-slot="form-body"]').evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
    "switch targets stay inside the scrollable form body",
  );
  assert.ok(await save.isDisabled());
  await name.fill("");
  await limit.fill("16");
  await save.click();
  assert.ok(await focused(name));
  await invalid(name, "请填写显示名称");
  await invalid(output, "输出上限需小于上下文长度");
  await name.fill("Atlas Plus");
  await save.click();
  assert.ok(await focused(output));
  await output.fill("8");
  await output.press("Control+Enter");
  await stage.locator('[aria-busy="true"]').first().waitFor();
  assert.ok(await name.isDisabled());
  assert.ok(await button(stage, "取消").isDisabled());
  await stage.getByText("已保存", { exact: true }).waitFor();
  await name.fill("未保存");
  await button(stage, "取消").click();
  assert.equal(await name.inputValue(), "Atlas Plus");
  assert.equal(await output.inputValue(), "8");
  await button(main, "动态字段").click();
  await button(stage, "添加问题").click();
  const prompt = stage.getByRole("textbox", { name: "问题 3" });
  assert.ok(await focused(prompt));
  await prompt.fill(await stage.getByRole("textbox", { name: "问题 2" }).inputValue());
  await invalid(prompt, "与前面的问题重复");
  await button(stage, "移除问题 2").click();
  assert.equal(await stage.getByRole("textbox").count(), 2);
  assert.equal(await stage.locator('[aria-invalid="true"]').count(), 0);
  await button(main, "组合控件").click();
  await button(stage, "安排导入").click();
  const day = button(stage, "导入日期");
  assert.ok(await focused(day));
  await invalid(day, "请选择导入日期");
  await invalid(stage.getByRole("combobox", { name: "导入时段" }), "请选择导入时段");
  await invalid(button(stage, "选择文档"), "请先选择文档");
  await day.click();
  await app.locator('[data-slot="popover-content"] button[data-day]').first().click();
  await stage.getByRole("combobox", { name: "导入时段" }).click();
  await app.getByRole("option", { name: "09:00" }).click();
  await stage.locator('input[type="file"]').setInputFiles({
    name: "文档.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("test"),
  });
  assert.equal(await stage.locator('[aria-invalid="true"]').count(), 0);
  await button(stage, "安排导入").click();
  await stage.getByText("已安排模拟导入").waitFor();

  await open("FormActions", "save-retry");
  const title = stage.getByRole("textbox", { name: /标题/ });
  await title.fill("设计周报");
  await button(stage, "保存").click();
  await stage.getByText("连接中断，草稿已保留").waitFor();
  assert.equal(await title.inputValue(), "设计周报");
  await button(stage, "重试").click();
  await stage.getByText("已保存", { exact: true }).waitFor();
  assert.ok(await button(stage, "保存").isDisabled());

  await open("表单弹窗", "new-library");
  const trigger = button(stage, "新建知识库");
  await trigger.click();
  const dialog = app.getByRole("dialog");
  const library = dialog.getByRole("textbox", { name: /名称/ });
  await library.waitFor();
  assert.ok(await focused(library));
  await library.fill("写作灵感");
  await library.press("Enter");
  await dialog.getByText("知识库名称已存在").waitFor();
  assert.ok(await focused(library));
  await library.fill("每周回顾");
  await library.press("Enter");
  await dialog.waitFor({ state: "detached" });
  await stage.getByText("已创建「每周回顾」").waitFor();
  assert.ok(await focused(trigger));
}

async function checkCollectionExamples(app) {
  const search = app.getByRole("searchbox", { name: "搜索全部" });
  const main = app.locator("main");
  const stage = main.locator(".library-stage");
  const open = async (term) => {
    await search.fill(term);
    await search.press("Enter");
  };
  await open("TableFooter");
  const usage = stage.getByRole("table", { name: "模型用量" });
  await usage.waitFor();
  const records = await usage.locator("tbody tr, tfoot tr").evaluateAll((rows) =>
    rows.map((row) =>
      Array.from(row.cells)
        .slice(-3)
        .map((cell) => Number(cell.textContent.replaceAll(",", ""))),
    ),
  );
  const totals = records.pop();
  assert.equal(records.length, 8);
  assert.deepEqual(
    totals,
    [0, 1, 2].map((column) => records.reduce((sum, row) => sum + row[column], 0)),
  );
  await button(main, "密度与长文本").click();
  const heights = [];
  for (const name of ["紧凑", "标准", "宽松"]) {
    await selectRadio(stage, name);
    heights.push((await stage.locator("tbody tr").first().boundingBox()).height);
  }
  assert.ok(heights[0] < heights[1] && heights[1] < heights[2], "table density changes the row heights");
  await open("数据表格");
  const table = stage.getByRole("table", { name: "模型配置" });
  const rows = table.locator("tbody tr");
  const model = stage.getByRole("searchbox", { name: "搜索模型" });
  await table.waitFor();
  assert.equal(await rows.count(), 5);
  await checkbox(table, "选择Atlas Pro").click();
  assert.notEqual(
    await style(button(stage, "第 1 页"), "background-color"),
    await style(button(stage, "第 2 页"), "background-color"),
  );
  await button(stage, "下一页").click();
  assert.equal(await button(stage, "第 2 页").getAttribute("aria-current"), "page");
  assert.equal(await rows.count(), 3);
  await stage.getByText("本页已选 0 项 · 另有 1 项未显示").waitFor();
  assert.ok(await button(stage, "停用本页所选").isDisabled());
  await checkbox(table, "选择Ember Lite").click();
  await button(stage, "停用本页所选").click();
  await rows.filter({ hasText: "Ember Lite" }).getByText("已停用").waitFor();
  await button(stage, "上一页").click();
  assert.ok(await checkbox(table, "选择Atlas Pro").isChecked());
  await rows.filter({ hasText: "Atlas Pro" }).getByText("已启用").waitFor();
  await button(stage, "清空选择").click();
  await button(table, "上下文").click();
  assert.equal(await table.locator("th[aria-sort=ascending]").innerText(), "上下文");
  assert.match(await rows.first().innerText(), /Ember Lite/);
  await stage.getByRole("combobox", { name: "按状态筛选" }).selectOption("off");
  assert.equal(await rows.count(), 3);
  await model.fill("不存在");
  await stage.getByText("没有匹配的模型").waitFor();
  await button(stage, "清除筛选").click();
  assert.equal(await model.inputValue(), "");
  await button(stage, "编辑 Ember Lite").click();
  const dialog = app.getByRole("dialog");
  const display = dialog.getByRole("textbox", { name: /显示名称/ });
  await display.fill("Atlas Pro");
  await button(dialog, "保存修改").click();
  await dialog.getByText("名称已存在，请换一个名称").waitFor();
  await display.fill("Ember 轻量版");
  await button(dialog, "保存修改").click();
  await dialog.waitFor({ state: "detached" });
  await stage.getByText("已保存 Ember 轻量版").waitFor();
  assert.ok(await button(stage, "编辑 Ember 轻量版").evaluate((el) => document.activeElement === el));
  await model.fill("轻量版");
  await button(stage, "编辑 Ember 轻量版").click();
  await display.fill("Ember Mini");
  await button(dialog, "保存修改").click();
  await dialog.waitFor({ state: "detached" });
  await stage.getByText("没有匹配的模型").waitFor();
  assert.ok(await model.evaluate((el) => document.activeElement === el));
  await button(main, "载入与空状态").click();
  const state = stage.getByRole("combobox", { name: "模拟状态" });
  await state.selectOption("loading");
  assert.equal(await stage.locator('[data-slot="skeleton"]').count(), 6);
  await state.selectOption("refreshing");
  await stage.getByText("产品设计规范").waitFor();
  await state.selectOption("error");
  await button(stage, "重新加载").click();
  assert.equal(await stage.locator("tbody tr").count(), 3);
  await state.selectOption("denied");
  await button(stage, "查看个人资料").click();
  assert.equal(await stage.locator("tbody tr").count(), 1);
  await stage.getByText("写作灵感").waitFor();
  await open("数据列表");
  await button(main, "普通列表").click();
  await stage.getByRole("switch", { name: "仅看收藏" }).click();
  await button(stage, "收藏产品设计规范").click();
  await stage.getByText("暂无收藏").waitFor();
  await button(stage, "查看全部").click();
  assert.equal(await stage.getByRole("listitem").count(), 3);
  await open("分页");
  await button(stage, "第 3 页").click();
  await stage.getByText("7–9 / 共 23 条").waitFor();
  await stage.getByRole("combobox", { name: "每页条数" }).selectOption("10");
  assert.ok(await button(stage, "上一页").isDisabled());
  await button(stage, "第 3 页").click();
  await stage.getByText("21–23 / 共 23 条").waitFor();
  assert.ok(await button(stage, "下一页").isDisabled());
}

async function checkSharedControls(app) {
  await navigate(app, "组件");
  const search = app.getByRole("searchbox", { name: "搜索全部" });
  const example = async (label) => {
    await search.fill(label);
    await button(app, "查看" + label + "详情").click();
  };
  await example("筛选工具栏");
  await button(app, "查看筛选工具栏代码").click();
  assert.match(await app.locator("pre").innerText(), /design-system\/components\/collection\/collection-toolbar/);
  await button(app, "预览筛选工具栏").click();
  await app.getByRole("searchbox", { name: "搜索知识库" }).fill("阅读");
  await app.getByText("共 1 个知识库", { exact: true }).waitFor();
  await button(app, "重置条件").click();
  await app.getByText("共 6 个知识库", { exact: true }).waitFor();
  await example("分段选择");
  const reading = app.getByRole("radiogroup", { name: "阅读状态" });
  assert.equal(await reading.getAttribute("data-size"), "default");
  await reading.getByRole("radio", { name: "全部" }).press("ArrowRight");
  await app.getByText("当前显示 6 篇笔记").waitFor();
  await app.getByRole("switch", { name: "紧凑尺寸" }).click();
  assert.equal(await reading.getAttribute("data-size"), "sm");
  const read = reading.getByRole("radio", { name: "已读", exact: true });
  assert.ok(await read.isChecked(), "resizing preserves the selected option");
  await read.press("ArrowRight");
  await app.getByText("当前显示 12 篇笔记").waitFor();
  const lock = app.getByRole("switch", { name: "禁用选择" });
  await lock.click();
  assert.equal(await reading.locator("input:disabled").count(), 3);
  await lock.click();
  assert.ok(await reading.getByRole("radio", { name: "未读" }).isChecked());
  await example("设置项");
  const keep = app.getByRole("switch", { name: "保留未发送的草稿" });
  await app.getByText("保留未发送的草稿", { exact: true }).click();
  assert.equal(await keep.getAttribute("aria-checked"), "false");
  await app.getByText("离开对话时清空输入框。", { exact: true }).waitFor();
  await example("设置分组");
  const main = app.getByRole("combobox", { name: "默认模型" });
  const backup = app.getByRole("combobox", { name: "备用模型" });
  assert.equal((await main.boundingBox()).x, (await backup.boundingBox()).x);
  await main.selectOption({ label: "Atlas Flash" });
  assert.equal(await backup.inputValue(), "Atlas Pro");
  await app.getByRole("switch", { name: "自动切换模型" }).click();
  assert.ok(await backup.isDisabled());
  assert.ok(await app.getByRole("switch", { name: "切换时提醒" }).isDisabled());
  await app.getByText("已自动保存", { exact: true }).waitFor();
  await button(app, "断网与重试").click();
  const sync = app.getByRole("switch", { name: "自动同步" });
  const attachments = app.getByRole("switch", { name: "同步附件" });
  await attachments.click();
  await sync.click();
  assert.ok(await attachments.isDisabled());
  await sync.click();
  assert.equal(await attachments.getAttribute("aria-checked"), "true");
  await app.getByText("连接中断，修改尚未保存").waitFor();
  await button(app, "撤销修改").click();
  assert.equal(await attachments.getAttribute("aria-checked"), "false");
  await attachments.click();
  await button(app, "重试保存").click();
  await app.getByText("已自动保存", { exact: true }).waitFor();
  assert.equal(await attachments.getAttribute("aria-checked"), "true");
  await example("按钮");
  await checkButtonLoading(app);
  await example("空状态");
  const empty = app.locator('[data-component="empty"]');
  const choices = empty.getByRole("radiogroup", { name: "空状态场景" });
  assert.equal(await choices.getAttribute("data-slot"), "segmented-control");
  assert.equal(await choices.getAttribute("data-size"), "sm");
  const message = empty.locator('[data-slot="empty-header"][role]');
  assert.equal(await message.getAttribute("role"), "status");
  assert.equal(await message.getByRole("button").count(), 0, "actions stay outside live regions");
  await choose(app, "无匹配");
  await message.getByText("没有匹配的知识库").waitFor();
  await button(empty, "清除筛选").click();
  await empty.getByText("筛选已清除").waitFor();
  await choose(app, "加载失败");
  assert.equal(await message.getAttribute("role"), "alert");
  await message.getByText("暂时无法加载").waitFor();
  await button(empty, "重新加载").click();
  await empty.getByText("已重新加载 6 个知识库").waitFor();
  await choose(app, "无权限");
  await message.getByText("没有访问权限").waitFor();
  assert.equal(await message.getAttribute("role"), "status");
  const actions = empty.locator('[data-slot="empty-content"]');
  assert.equal(await actions.getByRole("button").count(), 2);
  await button(actions, "载入示例").click();
  await empty.getByText("已添加示例笔记").waitFor();
  await button(empty, "清除示例").click();
  await button(actions, "新建笔记").click();
  await empty.getByText("已新建空白笔记").waitFor();
  assert.ok(await choices.getByRole("radio", { name: "无权限" }).isChecked());
  await example("虚拟列表");
  const records = app.getByRole("list", { name: "全部记录" });
  assert.ok((await records.getByRole("listitem").count()) < 20);
  await records.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await records.getByText("文档 10000", { exact: true }).waitFor();
  assert.ok((await records.getByRole("listitem").count()) < 20);
  await example("树形目录");
  const tree = app.getByRole("tree", { name: "目标目录" });
  await tree.press("ArrowLeft");
  await tree.press("ArrowLeft");
  assert.equal(await tree.getByRole("treeitem", { name: "项目资料" }).getAttribute("aria-expanded"), "false");
  await tree.press("ArrowRight");
  await tree.press("ArrowRight");
  await tree.press("ArrowDown");
  await tree.press("Space");
  assert.equal(await tree.getByRole("treeitem", { name: "调研" }).getAttribute("aria-selected"), "true");
  await example("多选框");
  const topic = app.getByRole("combobox", { name: "文档标签" });
  await topic.fill("调研");
  await app.getByRole("option", { name: "调研" }).click();
  await topic.press("Escape");
  await button(app, "移除设计").click();
  await button(app, "移除调研").waitFor();
  await example("数字输入");
  const amount = app.getByLabel("份数", { exact: true });
  await button(app, "增加份数").click();
  assert.equal(await amount.inputValue(), "4");
  await amount.press("ArrowDown");
  assert.equal(await amount.inputValue(), "3");
  await example("时段选择");
  const time = app.getByRole("combobox", { name: "提醒时间" });
  await time.click();
  await app.getByRole("option", { name: "10:15" }).click();
  await time.getByText("10:15").waitFor();
  await example("数据表格");
  await button(app, "排序与勾选").click();
  await checkbox(app, "选择产品设计规范").click();
  await button(app, "文档数").click();
  assert.ok(await checkbox(app, "选择产品设计规范").isChecked(), "sorting reorders the same sample rows");
  await navigate(app, "页面范例");
  await openTile(app, "management");
}

const selectRadio = (app, name) => app.getByRole("radio", { name, exact: true }).locator("..").click();
const checkbox = (app, name) => app.getByRole("checkbox", { name, exact: true });
async function scenario(app, label) {
  await app.getByRole("combobox", { name: /模拟状态/ }).click();
  await app.getByRole("option", { name: label, exact: true }).click();
}

async function checkPageInsets(app) {
  const insets = await app.locator('.pattern-frame [data-slot="page-layout"]').evaluate((root) => {
    const left = root.getBoundingClientRect().left;
    return ["page-header-row", "page-header-toolbar", "page-content", "status-bar"].flatMap((slot) => {
      const region = root.querySelector('[data-slot="' + slot + '"]');
      if (!region) return [];
      return [region.getBoundingClientRect().left - left + parseFloat(getComputedStyle(region).paddingInlineStart)];
    });
  });
  assert.ok(insets.length >= 2 && insets[0] > 0);
  assert.ok(Math.max(...insets) - Math.min(...insets) <= 1, "page regions share one horizontal inset");
}

async function checkManagement(page, app) {
  const table = app.getByRole("table", { name: "知识库" });
  const all = checkbox(app, "选择当前结果");
  const search = app.getByRole("searchbox", { name: "搜索知识库" });
  const confirm = app.getByRole("alertdialog");
  await table.waitFor();
  assert.deepEqual(await app.locator(".pattern-tools").getByRole("button").allInnerTexts(), ["预览", "拆解", "代码"]);
  await checkPageInsets(app);
  assert.equal(await table.getByRole("row").count(), 7);
  await search.fill("读书");
  assert.equal(await table.getByRole("row").count(), 2);
  await search.press("Escape");
  assert.equal(await search.inputValue(), "");
  assert.ok(await search.evaluate((el) => el === document.activeElement));
  await selectRadio(app, "团队");
  assert.equal(await table.getByRole("row").count(), 5);
  await button(app, "只看收藏").click();
  assert.equal(await table.getByRole("row").count(), 2);
  await button(app, "收藏产品设计规范").click();
  await button(app, "清除筛选").click();
  await button(app, "收藏产品设计规范").click();

  await checkbox(app, "选择写作灵感").click();
  assert.equal(await all.getAttribute("aria-checked"), "mixed");
  assert.ok(await all.locator("svg.lucide-minus").isVisible());
  await button(table, "文档数").click();
  assert.equal(await table.locator("th[aria-sort]").getAttribute("aria-sort"), "ascending");
  assert.match(await table.getByRole("row").nth(1).innerText(), /项目周报/);
  await selectRadio(app, "列表");
  await app.getByRole("list", { name: "知识库" }).waitFor();
  assert.ok(await checkbox(app, "选择写作灵感").isChecked());
  await button(app, "列表排序，文档数升序").click();
  await app.getByRole("menuitemradio", { name: "降序" }).click();
  await selectRadio(app, "表格");
  assert.equal(await table.locator("th[aria-sort]").getAttribute("aria-sort"), "descending");
  await selectRadio(app, "团队");
  assert.ok(await button(app, "移除可见项").isDisabled());
  await all.click();
  await app.getByText("已选 5 项 · 1 项未显示").waitFor();
  await button(app, "移除 4 项").click();
  await confirm.getByText(/另有 1 项未显示/).waitFor();
  assert.ok(await button(confirm, "取消").evaluate((el) => document.activeElement === el));
  await button(confirm, "取消").click();
  await button(app, "移除 4 项").click();
  await button(confirm, "确认移除").click();
  await button(app, "清除筛选").click();
  assert.ok(await checkbox(app, "选择写作灵感").isChecked());
  assert.equal(await table.getByRole("row").count(), 3);
  await button(app, "取消选择").click();

  await button(app, "新建知识库").click();
  const dialog = app.getByRole("dialog", { name: "新建知识库" });
  assert.equal(await style(dialog, "--primary"), "#85baff");
  const input = dialog.getByRole("textbox", { name: "知识库名称" });
  await button(dialog, "创建").click();
  await dialog.getByRole("alert").filter({ hasText: "请输入知识库名称" }).waitFor();
  await input.fill(" 写作灵感 ");
  await dialog.getByRole("alert").filter({ hasText: "已有同名知识库" }).waitFor();
  await input.fill("临时手册");
  await input.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  assert.ok(await button(dialog, "创建").isEnabled());
  await input.press("Escape");
  await button(confirm, "继续编辑").click();
  assert.equal(await input.inputValue(), "临时手册");
  await dialog.getByRole("switch", { name: "加入收藏" }).click();
  await input.press("Enter");
  await button(dialog, "创建中").waitFor();
  assert.ok(await button(dialog, "取消").isDisabled());
  await page.keyboard.press("Escape");
  assert.ok(await dialog.isVisible(), "the pending form stays open");
  await dialog.waitFor({ state: "detached" });
  assert.equal(await button(app, "收藏临时手册").getAttribute("aria-pressed"), "true");
  await app.waitForFunction(() => document.activeElement.getAttribute("aria-label") === "新建知识库");

  await scenario(app, "下次保存失败");
  await button(app, "编辑临时手册").click();
  const edit = app.getByRole("dialog", { name: "编辑知识库" });
  const name = edit.getByRole("textbox", { name: "知识库名称" });
  await name.fill("新手册");
  await button(edit, "保存修改").click();
  await button(edit, "重试").waitFor();
  assert.equal(await name.inputValue(), "新手册");
  await button(edit, "重试").click();
  await button(app, "编辑新手册").waitFor();
  await scenario(app, "刷新中");
  await app.getByText("正在刷新").waitFor();
  await button(app, "编辑新手册").waitFor();
  await scenario(app, "首次加载");
  await app.getByRole("status", { name: "正在加载知识库" }).waitFor();
  await scenario(app, "加载失败");
  await button(app, "重新加载").click();
  await table.waitFor();
  await scenario(app, "无权限");
  await button(app, "重新检查权限").click();
  await scenario(app, "暂无数据");
  await app.getByText("还没有知识库").waitFor();
  await button(app, "新建知识库").click();
  await input.fill("第一条记录");
  await input.dispatchEvent("keydown", { key: "Escape", isComposing: true });
  assert.equal(await confirm.count(), 0, "IME cancellation keeps the editor open");
  await dialog.getByRole("textbox", { name: /说明/ }).press("Control+Enter");
  await button(app, "编辑第一条记录").waitFor();
  await app.waitForFunction(() => document.activeElement.getAttribute("aria-label") === "新建知识库");
  await button(app, "后退").click();
  await openTile(app, "management");
  assert.equal(await table.getByRole("row").count(), 7);
  await button(app, "代码").click();
  const source = await app.locator("pre").innerText();
  assert.match(source, /useSelection/);
  await button(app, "复制批量管理代码").click();
  await page.waitForFunction((text) => window.copied === text, source);
  await button(app, "预览").click();
}

async function checkSplit(page, app) {
  await button(app, "分栏编辑").click();
  const pane = app.locator('[data-slot="split-master"]');
  const detail = app.locator('[data-slot="split-detail"]');
  const name = detail.getByRole("textbox", { name: "知识库名称" });
  const confirm = app.getByRole("alertdialog");
  const second = pane.getByRole("button", { name: /用户访谈记录/ });
  await name.fill("设计资料");
  await second.click();
  await button(confirm, "继续编辑").click();
  assert.equal(await name.inputValue(), "设计资料");
  await button(detail, "保存修改").click();
  await detail.getByText("已保存", { exact: true }).waitFor();
  await pane.getByRole("button", { name: /设计资料/ }).waitFor();
  await name.fill("新草稿");
  const folder = button(app.locator(".lab-nav:visible"), "组件");
  await folder.click();
  assert.equal(await confirm.count(), 0, "folding the group is not a navigation");
  if ((await folder.getAttribute("aria-expanded")) === "false") await folder.click();
  await button(categoriesIn(app), "全部组件").click();
  await button(confirm, "继续编辑").click();
  assert.equal(await name.inputValue(), "新草稿");
  await second.click();
  await button(confirm, "放弃修改").click();
  assert.equal(await name.inputValue(), "用户访谈记录");
  await page.setViewportSize({ width: 630, height: 780 });
  await button(detail, "返回列表").click();
  const search = pane.getByRole("searchbox");
  await search.fill("访谈");
  await second.click();
  assert.equal(await name.inputValue(), "用户访谈记录");
  await name.fill("修改中");
  await button(detail, "返回列表").click();
  await button(confirm, "放弃修改").click();
  assert.equal(await search.inputValue(), "访谈");
  await app.waitForFunction(
    () => document.activeElement.textContent.includes("用户访谈记录") && document.activeElement.tagName === "BUTTON",
  );
  await search.fill("");
  await page.setViewportSize({ width: 320, height: 640 });
  const last = pane.getByRole("button", { name: /项目周报/ });
  await last.scrollIntoViewIfNeeded();
  const scrollTop = await pane.evaluate((el) => el.scrollTop);
  assert.ok(scrollTop > 0);
  await last.click();
  const longTitle = "项目资料".repeat(6);
  await name.fill(longTitle);
  await name.press("Control+Enter");
  await detail.getByText("已保存", { exact: true }).waitFor();
  assert.ok(
    await detail.locator('[data-slot="split-content"]').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    "long titles do not widen the details panel",
  );
  await button(detail, "返回列表").click();
  await app.waitForFunction(
    (title) => document.activeElement.tagName === "BUTTON" && document.activeElement.textContent.includes(title),
    longTitle,
  );
  assert.ok(Math.abs((await pane.evaluate((el) => el.scrollTop)) - scrollTop) < 2);
  await page.setViewportSize({ width: 1366, height: 850 });
  await detail.waitFor();
  assert.equal(await name.inputValue(), longTitle);
}

async function checkSettings(page, app) {
  await button(app, "多组表单").click();
  const form = app.getByRole("form", { name: "知识库设置" });
  const name = form.getByRole("textbox", { name: "知识库名称" });
  const tabs = form.getByRole("tablist", { name: "设置分组" });
  const group = form.getByRole("combobox", { name: "设置分组" });
  const save = button(form, "保存修改");
  await name.waitFor();
  assert.ok(await save.isDisabled());
  await name.fill("整理中的资料");
  await tabs.getByRole("tab", { name: "基本信息" }).press("ArrowDown");
  const archive = form.getByRole("switch", { name: "自动归档" });
  await archive.click();
  await page.setViewportSize({ width: 380, height: 690 });
  await group.waitFor();
  await checkPageInsets(app);
  assert.equal(await group.inputValue(), "content");
  assert.ok(await archive.isChecked());
  assert.equal(await form.getByRole("tabpanel").count(), 1);
  await group.selectOption("general");
  assert.equal(await name.inputValue(), "整理中的资料");
  await button(app, "后退").click();
  await button(app.getByRole("alertdialog"), "继续编辑").click();
  assert.equal(await name.inputValue(), "整理中的资料");
  await scenario(app, "下次保存失败");
  await name.press("Control+Enter");
  await form.getByText("保存失败，已保留修改").waitFor();
  assert.equal(await name.inputValue(), "整理中的资料");
  await button(form, "重试").click();
  await form.getByText("已保存", { exact: true }).waitFor();
  assert.ok(await save.isDisabled());
  await name.fill(" ");
  assert.ok(await save.isDisabled());
  await button(form, "还原").click();
  await button(app.getByRole("alertdialog"), "放弃修改").click();
  assert.equal(await name.inputValue(), "整理中的资料");
  await page.setViewportSize({ width: 1366, height: 850 });
  await tabs.getByRole("tab", { name: "内容管理" }).click();
  assert.ok(await archive.isChecked());
  await tabs.getByRole("tab", { name: "基本信息" }).click();
  assert.equal(await name.inputValue(), "整理中的资料");
}

async function checkDetail(page, app) {
  await button(app, "资源详情").click();
  const aside = app.locator('[data-slot="page-aside"]');
  const overview = app.getByRole("region", { name: "概览", exact: true });
  const toolbar = app.getByRole("toolbar", { name: "文档工具" });
  const edit = app.getByRole("button", { name: /^编辑知识库简介/ });
  const input = app.getByRole("textbox", { name: "知识库简介" });
  assert.ok((await aside.boundingBox()).x > (await overview.boundingBox()).x);
  await edit.click();
  await input.fill("   ");
  await input.press("Enter");
  await app.getByText("请填写知识库简介").waitFor();
  await input.press("Escape");
  assert.ok(await edit.evaluate((el) => el === document.activeElement));
  await edit.click();
  await input.fill("近期设计评审");
  await input.press("Enter");
  await app.getByText("近期设计评审").waitFor();
  await button(toolbar, "最近更新").press("ArrowRight");
  await app.waitForFunction(() => document.activeElement.getAttribute("aria-label") === "按名称");
  await page.keyboard.press("Space");
  assert.equal(await button(toolbar, "按名称").getAttribute("aria-pressed"), "true");
  await button(toolbar, "仅看星标").click();
  const documents = app.getByRole("list", { name: "近期文档" });
  assert.equal(await documents.getByRole("listitem").count(), 2);
  await button(toolbar, "文档工具的更多操作").click();
  await app.getByRole("menuitem", { name: "隐藏分类" }).click();
  assert.equal(await documents.locator("[data-slot=badge]").count(), 0);
  await scenario(app, "刷新中");
  await app.getByText("正在刷新文档").waitFor();
  assert.ok(await app.locator('[data-slot="toolbar"]').evaluate((el) => el.closest("[inert]") !== null));
  await scenario(app, "正常状态");
  await page.setViewportSize({ width: 320, height: 680 });
  const list = await documents.boundingBox();
  assert.ok((await aside.boundingBox()).y >= list.y + list.height - 1);
  await page.setViewportSize({ width: 1366, height: 850 });
}

async function checkFiles(page, app) {
  await button(app, "文件管理").click();
  const folder = app.getByRole("button", { name: /^筛选目录/ });
  const file = { name: "草稿.txt", mimeType: "text/plain", buffer: Buffer.from("<b>原样显示</b>") };
  await checkbox(app, "选择设计评审.md").click();
  await checkbox(app, "选择待办清单.txt").click();
  await folder.click();
  const tree = app.getByRole("tree", { name: "筛选目录" });
  await tree.waitFor();
  assert.ok(await tree.evaluate((el) => el === document.activeElement));
  await tree.press("ArrowDown");
  await tree.press("Enter");
  await app.getByText("已选 2 项 · 1 项未显示").waitFor();
  await button(app, "移除 1 项").click();
  await button(app.getByRole("alertdialog"), "确认移除").click();
  await app.getByText("已选 1 项 · 1 项未显示").waitFor();
  await page.setViewportSize({ width: 375, height: 690 });
  await app.getByRole("list", { name: "文件", exact: true }).waitFor();
  await checkPageInsets(app);
  await folder.click();
  await tree.getByRole("treeitem", { name: "全部目录" }).click();
  assert.ok(await checkbox(app, "选择待办清单.txt").isChecked());
  await button(app, "取消选择").click();
  await button(app, "添加文件").click();
  const dialog = app.getByRole("dialog", { name: "添加文件" });
  await dialog.locator('input[type="file"]').setInputFiles(file);
  await button(dialog, "添加").click();
  await button(app, "预览草稿.txt").click();
  const preview = app.getByRole("dialog", { name: "文件预览" });
  assert.equal(await preview.getByLabel("文件内容").innerText(), "<b>原样显示</b>");
  assert.equal(await preview.locator("pre b").count(), 0);
  await page.keyboard.press("Escape");
  await preview.waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 1366, height: 850 });
  await app.getByRole("table", { name: "文件", exact: true }).waitFor();
  await checkPageInsets(app);
}

async function checkAIElements(page, app) {
  await navigate(app, "组件");
  const categories = categoriesIn(app);
  await button(categories, "AI Elements").click();
  const example = (id) => app.locator(`[data-component="${id}"]`);
  for (const title of ["对话与输入", "过程与确认", "任务与协作", "引用与来源", "开发与产物", "配套组件"]) {
    await app.getByRole("heading", { name: title, exact: true }).waitFor();
  }
  assert.equal(await app.locator("article[data-component]").count(), 26);
  const search = app.getByRole("searchbox", { name: "搜索全部" });
  await search.fill("ModelPicker");
  await search.press("Enter");
  const model = example("model-selector");
  await button(model, "模型，DeepSeek").click();
  await app.getByRole("menuitemradio", { name: "Qwen3" }).click();
  await button(model, "模型，Qwen3").waitFor();
  await selectRadio(model, "无模型");
  assert.ok(await button(model, "模型，暂无可用模型").isDisabled());
  await selectRadio(model, "可选");
  await button(model, "模型，Qwen3").waitFor();
  await selectRadio(model, "选项失效");
  await button(model, "模型，当前模型不可用").waitFor();
  await button(model, "查看模型选择代码").click();
  assert.match(await model.locator("pre").innerText(), /design-system\/components\/ai-elements\/model-selector/);
  await button(app, "后退").click();
  await button(app, "清空搜索框").click();

  await openTile(app, "prompt-input");
  const prompt = example("prompt-input");
  await button(prompt, "附加示例文档").click();
  await button(prompt, "移除设计手册.pdf").click();
  const entry = prompt.getByRole("textbox");
  assert.ok(await button(prompt, "发送消息").isDisabled());
  await entry.fill("段落");
  await entry.press("Shift+Enter");
  assert.equal(await entry.inputValue(), "段落\n");
  await entry.dispatchEvent("keydown", { key: "Enter", isComposing: true, bubbles: true });
  assert.equal(await entry.inputValue(), "段落\n");
  await entry.press("Enter");
  await prompt.getByRole("status").waitFor();
  assert.equal(await entry.inputValue(), "");

  await button(app, "后退").click();
  await openTile(app, "chat");
  const chat = example("chat");
  await chat.getByRole("textbox").fill("布局");
  await button(chat, "发送消息").click();
  await button(chat, "停止生成").click();
  await chat.getByText(/已停止/).waitFor();
  await button(chat, "发送消息").waitFor();

  await button(app, "后退").click();
  await openTile(app, "trace");
  const trace = example("trace");
  const expand = trace.getByRole("button", { name: /更新索引/ });
  assert.equal(await expand.getAttribute("aria-expanded"), "true");
  await expand.click();
  await selectRadio(trace, "失败");
  assert.equal(await expand.getAttribute("aria-expanded"), "false");
  await expand.click();
  await selectRadio(trace, "完成");
  assert.equal(await expand.getAttribute("aria-expanded"), "true");
  await button(app, "后退").click();
  await openTile(app, "confirmation");
  await button(example("confirmation"), "拒绝").click();
  await example("confirmation").getByText("已拒绝", { exact: true }).waitFor();
  await button(app, "后退").click();
  await openTile(app, "queue");
  await button(example("queue"), "上移核对引用").click();
  assert.match(await example("queue").getByRole("listitem").first().innerText(), /核对引用/);
  await button(app, "后退").click();
  await openTile(app, "questionnaire");
  const question = example("questionnaire");
  assert.ok(await button(question, "提交回答").isDisabled());
  await question.getByRole("radio", { name: "表格对照" }).click();
  await button(question, "提交回答").click();
  await question.getByText("已选择表格", { exact: true }).waitFor();
  await button(question, "重新回答").click();
  await button(question, "跳过").click();
  await question.getByText("已跳过", { exact: true }).waitFor();
  await button(app, "后退").click();
  await openTile(app, "test-results");
  const tests = example("test-results");
  await tests.getByText("2 / 3 通过").waitFor();
  await tests.getByText("等待保存回执超时").waitFor();
  await button(tests, "重跑失败用例").click();
  await tests.getByText("3 / 3 通过").waitFor();
  await tests.getByText("2 / 2 通过").waitFor();
  await button(app, "后退").click();
  await openTile(app, "inline-citation");
  const citation = button(example("inline-citation"), "引用 1，页面布局与间距");
  await citation.hover();
  await app.getByRole("tooltip").filter({ hasText: "基础布局" }).waitFor();
  await citation.click();
  await app.getByRole("dialog", { name: "来源 1" }).waitFor();
  await page.keyboard.press("Escape");
  await citation.press("Enter");
  await button(app.getByRole("dialog", { name: "来源 1" }), "查看原文").click();
  await button(example("inline-citation"), "收起原文").click();

  await button(app, "后退").click();
  await openTile(app, "message-scroller");
  const scroll = example("message-scroller");
  const viewport = scroll.getByRole("log");
  const position = () => viewport.evaluate((el) => el.scrollTop);
  assert.ok((await position()) > 0);
  await viewport.evaluate((el) => {
    el.scrollTop = 42;
    el.dispatchEvent(new Event("scroll"));
  });
  const jump = button(scroll, "回到最新消息");
  await jump.waitFor();
  const y = () =>
    viewport.evaluate(
      (el) =>
        Array.from(el.querySelectorAll("p"))
          .find((row) => row.textContent === "第 24 条消息")
          .getBoundingClientRect().top - el.getBoundingClientRect().top,
    );
  const before = await y();
  await button(scroll, "加载更早消息").click();
  assert.ok(Math.abs((await y()) - before) <= 1, "history keeps the visible message anchored");
  const top = await position();
  await button(scroll, "追加一条").click();
  assert.equal(await position(), top);
  await jump.click();
  await button(scroll, "追加一条").click();
  assert.ok(
    await viewport.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop <= 1),
    "new rows follow the bottom",
  );
  await button(categories, "通用").click();
}

async function checkRegionLayout(page, app) {
  const demo = app.locator('[data-component="pane"]');
  const sidebar = demo.getByRole("region", { name: "文档详情" });
  const grip = demo.getByRole("separator", { name: "调节右栏宽度" });
  const table = demo.getByRole("table", { name: "知识库文档" });
  await table.waitFor();
  await button(table, "图标使用规范").click();
  await sidebar.getByText("图标使用规范", { exact: true }).waitFor();
  await button(demo, "显示间距").click();
  await demo.getByText(/水平内边距 \d+ px/).waitFor();
  const width = async () => (await sidebar.boundingBox()).width;
  const initial = await width();
  await grip.scrollIntoViewIfNeeded();
  const bounds = await grip.boundingBox();
  const x = bounds.x + bounds.width / 2,
    y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 38, y, { steps: 5 });
  await page.mouse.up();
  const dragged = await width();
  assert.ok(dragged > initial + 18, "dragging changes the right pane width");
  await grip.press("ArrowRight");
  const adjusted = await width();
  assert.ok(adjusted < dragged, "the separator also supports the keyboard");
  await selectRadio(demo, "表单");
  const name = demo.getByRole("textbox", { name: "文档名称" });
  assert.equal(await name.inputValue(), "图标使用规范");
  await name.fill("图标尺寸");
  await sidebar.getByText("图标尺寸", { exact: true }).waitFor();
  assert.ok(Math.abs((await width()) - adjusted) <= 1, "editing keeps the adjusted width");
  await selectRadio(demo, "AI 问答");
  await demo.getByText("小图标需要多大的按钮？").waitFor();
  assert.ok(Math.abs((await width()) - adjusted) <= 1, "the body can change independently of pane width");
  await selectRadio(demo, "右栏通高");
  const heading = demo.getByText("设计知识库", { exact: true });
  assert.ok((await sidebar.boundingBox()).y <= (await heading.boundingBox()).y);
  await selectRadio(demo, "上下");
  assert.equal(await sidebar.count(), 0);
  await selectRadio(demo, "顶部通栏");
  await selectRadio(demo, "表格");
  await button(table, "图标尺寸").waitFor();
  await selectRadio(demo, "表单");
  await button(demo, "重置文档").click();
  assert.equal(await name.inputValue(), "图标使用规范");
  await selectRadio(demo, "表格");
  await page.setViewportSize({ width: 390, height: 800 });
  await grip.waitFor({ state: "detached" });
  assert.ok((await sidebar.boundingBox()).y > (await table.boundingBox()).y);
  await page.setViewportSize({ width: 1366, height: 850 });
  await grip.waitFor();
  await button(demo, "查看内容区域代码").click();
  assert.match(await demo.locator("pre").innerText(), /ResizablePanelGroup/);
  await button(app, "后退").click();
}

async function checkLayoutPatterns(page, app) {
  await navigate(app, "组件");
  const categories = categoriesIn(app);
  await button(categories, "表格与列表").click();
  await button(app, "查看数据列表详情").click();
  const dataList = app.locator('[data-component="selection-list"] .library-stage');
  await dataList.getByRole("checkbox", { name: "选择当前结果" }).click();
  await dataList.getByRole("switch", { name: "允许多选" }).click();
  assert.equal(await dataList.getByRole("checkbox").count(), 0);
  assert.equal(await dataList.getByRole("listitem").count(), 4);
  await button(app, "后退").click();
  await button(categories, "布局与页面结构").click();
  for (const name of ["区域组合", "基础布局", "区域标题与操作", "可选组合"]) {
    await app.getByRole("heading", { name, exact: true }).waitFor();
  }
  await openTile(app, "pane");
  await checkRegionLayout(page, app);
  await button(app, "查看页面布局详情").click();
  const pageDemo = app.locator('[data-component="page-layout"]');
  const regions = pageDemo.locator('[data-slot="page-aside"], [data-slot="page-footer"]');
  assert.equal(await regions.count(), 0);
  await pageDemo.getByRole("switch", { name: "显示辅助区" }).click();
  await pageDemo.getByRole("switch", { name: "显示底栏" }).click();
  assert.equal(await regions.count(), 2);
  await button(app, "后退").click();
  await navigate(app, "页面范例");
  assert.equal(await app.locator("main [data-open]").count(), 9);
  await openTile(app, "applications");
  const frame = app.locator(".pattern-frame");
  const dialog = app.getByRole("dialog");
  const alert = app.getByRole("alertdialog");
  await checkPageInsets(app);
  const rows = frame.getByRole("listitem");
  assert.equal(await rows.count(), 7);
  assert.equal(await frame.getByRole("checkbox").count(), 0);
  assert.equal(await frame.locator('[data-slot="status-bar"]').count(), 0);
  assert.equal(await style(rows.first(), "border-bottom-width"), "1px");
  const search = frame.getByRole("searchbox", { name: "搜索应用" });
  await search.fill("知识库");
  assert.equal(await rows.count(), 1);
  await frame.getByRole("button", { name: /知识库工具权限/ }).click();
  await dialog.getByRole("switch", { name: "检索知识库" }).click();
  await button(dialog, "保存权限").click();
  await frame.getByRole("button", { name: /知识库工具权限，已授权 2 项/ }).waitFor();
  const toggle = frame.getByRole("switch", { name: "启用知识库" });
  await toggle.click();
  assert.ok(!(await toggle.isChecked()));
  await search.press("Escape");
  await frame.getByRole("tab", { name: "社区市场" }).click();
  await button(frame, "安装").first().click();
  await button(dialog, "安装应用").click();
  await frame.getByRole("button", { name: "网页摘录详情" }).waitFor();
  assert.equal(await rows.count(), 8);
  await button(app, "后退").click();
  await openTile(app, "applications");
  assert.equal(await rows.count(), 7);
  await scenario(app, "加载失败");
  await button(frame, "重新加载").click();
  await button(app, "卡片浏览").click();
  const cards = frame.locator('[data-slot="card"]');
  assert.equal(await cards.count(), 6);
  const width = (await cards.first().boundingBox()).width;
  await frame.getByRole("tab", { name: "研发" }).click();
  assert.equal(await cards.count(), 2);
  assert.ok(Math.abs((await cards.first().boundingBox()).width - width) < 1, "filtering keeps the same tracks");
  await button(frame, "编辑代码审查员").click();
  await dialog.getByRole("textbox", { name: "名称" }).fill("审查搭档");
  await button(dialog, "保存").click();
  await button(frame, "编辑审查搭档").waitFor();
  await button(app, "代码").click();
  assert.match(await app.locator(".library-code").innerText(), /<Grid columns=\{3\}/);
  await button(app, "预览").click();
  await button(frame, "编辑审查搭档").waitFor();

  await button(app, "分组设置").click();
  await checkPageInsets(app);
  assert.equal(await frame.locator('[data-slot="settings-section"]').count(), 2);
  assert.equal(await frame.getByRole("tablist").count(), 0);
  const outer = await style(app.locator(".lab-page"), "--primary");
  await button(frame, "浅色").click();
  await button(frame, "陶土").click();
  assert.equal(await style(frame.getByRole("heading", { name: "外观" }), "--primary"), "#ae4d2f");
  assert.equal(await style(app.locator(".lab-page"), "--primary"), outer);
  await button(app, "主从编辑").click();
  await button(alert, "继续编辑").click();
  await scenario(app, "下次保存失败");
  await button(frame, "应用更改").click();
  await frame.getByRole("alert").waitFor();
  await button(frame, "重试").click();
  await button(frame, "恢复默认").waitFor();
  await button(app, "主从编辑").click();
  await checkPageInsets(app);
  const endpoint = frame.getByRole("textbox", { name: /接口地址/ });
  await endpoint.fill("invalid");
  assert.ok(await button(frame, "保存更改").isDisabled());
  await endpoint.fill("https://example.test/api");
  await button(frame, "DeepSeek").click();
  await button(alert, "继续编辑").click();
  assert.equal(await endpoint.inputValue(), "https://example.test/api");
  await button(frame, "保存更改").click();
  await button(frame, "添加模型").click();
  await dialog.getByRole("textbox", { name: "模型 ID" }).fill("new-model");
  await button(dialog, "添加").click();
  await button(frame, "保存更改").click();
  await button(frame, "DeepSeek").click();
  assert.ok(!(await button(frame, "new-model").isVisible()));
  await button(frame, "OpenAI").click();
  await button(frame, "new-model").waitFor();
  assert.equal(await endpoint.inputValue(), "https://example.test/api");
  await page.setViewportSize({ width: 390, height: 740 });
  await button(frame, "全部服务商").click();
  await app.waitForFunction(() => document.activeElement.getAttribute("aria-label") === "OpenAI");
  await button(frame, "DeepSeek").click();
  await endpoint.fill("https://example.test/draft");
  await button(frame, "全部服务商").click();
  await button(alert, "放弃修改").click();
  await app.waitForFunction(() => document.activeElement.getAttribute("aria-label") === "DeepSeek");
  await page.setViewportSize({ width: 1366, height: 850 });
  await endpoint.waitFor();
  assert.equal(await endpoint.inputValue(), "https://api.deepseek.com");
  await navigate(app, "组件");
  await button(categories, "通用").click();
}

async function desktop(page, app) {
  await checkPreviewTools(app);
  await checkBrowsing(page, app);
  const tools = button(app, "试调样式");
  const bounds = await tools.boundingBox();
  assert.ok(bounds.y >= viewport.safeArea.top);
  assert.ok(bounds.x + bounds.width <= (await app.locator("main").boundingBox()).x, "tools stay in the sidebar");
  assert.ok(page.viewportSize().height - bounds.y - bounds.height < 40, "tools stay at the bottom");
  const title = app.getByRole("heading", { name: "设计总览", level: 1 });
  assert.equal(await style(title, "--primary"), "#5a56d6");
  await page.evaluate(() =>
    window.send({
      type: "host:theme",
      theme: "light",
      themeTokens: {
        "--primary": "#2064be",
        "--radius": ".5rem",
        "--control-height": "2.5rem",
      },
    }),
  );
  await navigate(app, "全部基础");
  await app.getByText("--primary · #2064BE").waitFor();
  await button(app, /色阶 100 /).click();
  await app.getByText(/色阶 100 · #/).waitFor();
  await navigate(app, "色彩");
  await button(app, "复制 --primary").click();
  await page.waitForFunction(() => window.copied === "--primary");
  await app.getByText("已复制 --primary", { exact: true }).waitFor();
  await choose(app, "状态");
  await button(app, "复制 --error").waitFor();
  await preset(app).hover();
  const hint = app.getByRole("tooltip").filter({ hasText: "宿主样式" });
  await hint.waitFor();
  assert.equal(await style(hint, "--primary"), "#2064be");
  await preset(app).press("Enter");
  await app.getByRole("option", { name: "海蓝" }).click();
  assert.match(await preset(app).getAttribute("aria-label"), /海蓝/);
  await app.waitForFunction(() => document.activeElement?.classList.contains("lab-preset"));
  assert.equal(await app.getByRole("tooltip").count(), 0, "restoring focus must not reopen the tooltip");
  await tools.click();
  await choose(app, "宽松");
  await app.getByLabel("正文字号").fill("17");
  await app.getByLabel("基准圆角").fill("16");
  assert.equal(await app.getByRole("button", { name: /仅预览|还原宿主样式/ }).count(), 0);
  await navigate(app, "全部基础");
  await page.setViewportSize({ width: 1120, height: 720 });
  const scenes = await app.locator(".lab-scenes").boundingBox();
  assert.ok(scenes.y < page.viewportSize().height - 165, "editing should keep component previews in view");
  await button(app, "深色").click();
  await navigate(app, "文字排版");
  await app.getByText("24 / 32", { exact: true }).waitFor();
  await navigate(app, "间距与尺寸");
  await app.getByText("--control-height · 40 px").waitFor();
  await navigate(app, "圆角与阴影");
  await app.getByText("13 px", { exact: true }).waitFor();
  await navigate(app, "交互动效");
  assert.ok(await button(app, "播放示例").isDisabled());
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await button(app, "播放示例").click();
  assert.equal(await style(app.locator('[data-speed="fast"]'), "animation-name"), "lab-confirm");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button(app, "关闭试调").click();
  await page.setViewportSize({ width: 1366, height: 850 });
  await checkFamilyExamples(page, app);
  await checkCollectionExamples(app);
  await checkSharedControls(app);
  await checkManagement(page, app);
  await checkSplit(page, app);
  await checkSettings(page, app);
  await checkDetail(page, app);
  await checkFiles(page, app);
  await checkAIElements(page, app);
  await checkLayoutPatterns(page, app);
  await navigate(app, "组件");
  await checkGallery(page, app);
  await checkButtonStates(page, app);
  await choose(app, "禁用");
  assert.ok(await button(app, "保存草稿").isDisabled());
  await choose(app, "焦点");
  assert.equal(await style(button(app, "保存草稿"), "outline-width"), "2px");
  await button(app, "后退").click();
  await navigate(app, "全部基础");
  await button(app, "查看封面").click();
  assert.equal(await style(app.getByRole("dialog"), "--primary"), "#85baff");
  await page.keyboard.press("Escape");
  await app.getByRole("dialog").waitFor({ state: "hidden" });
  await button(app, "更多选项").click();
  await app.getByRole("menuitem", { name: "清空标题" }).click();
  await app.getByRole("alert").filter({ hasText: "请输入笔记标题" }).waitFor();
  await app.getByText("查看组件用法", { exact: true }).click();
  const example = await app.getByLabel("笔记组件用法").innerText();
  const copy = button(app, "复制组件示例");
  await copy.click();
  await page.waitForFunction((text) => window.copied === text, example);
  await page.evaluate(() => {
    window.denyClipboard = true;
  });
  await copy.click();
  const manual = app.getByRole("textbox", { name: "待复制内容" });
  await manual.waitFor();
  assert.equal(await style(manual, "--primary"), "#85baff");
  await app.waitForFunction(() => {
    const field = document.activeElement;
    return field.tagName === "TEXTAREA" && field.selectionStart === 0 && field.selectionEnd === field.value.length;
  });
  assert.equal(await manual.inputValue(), example);
  await page.keyboard.press("Escape");
  await manual.waitFor({ state: "detached" });
  await app.waitForFunction(() => document.activeElement.getAttribute("aria-label") === "复制组件示例");
  assert.equal(await button(app, "明暗对照").count(), 0);
  await choose(app, "表单");
  const notebook = app.locator(".lab-scenes");
  await button(app, "浅色").click();
  await notebook.getByLabel("标题", { exact: true }).fill("湖畔手记");
  await button(app, "深色").click();
  assert.equal(await notebook.getByLabel("标题", { exact: true }).inputValue(), "湖畔手记");
  await notebook.getByLabel("正文", { exact: true }).fill("北岸木桥\n松林栈道");
  await button(app, "浅色").click();
  assert.equal(await notebook.getByLabel("正文", { exact: true }).inputValue(), "北岸木桥\n松林栈道");
  for (const [mode, scheme] of [
    ["浅色", "light"],
    ["深色", "dark"],
  ]) {
    await button(app, mode).click();
    const save = button(notebook, "保存笔记");
    assert.equal(await style(save, "height"), "40px");
    assert.equal(await style(save, "color-scheme"), scheme);
    assert.equal(await style(save, "border-radius"), "13px");
  }
  await notebook.getByLabel("标题", { exact: true }).press("Enter");
  await button(notebook, "打开笔记《湖畔手记》").click();
  await notebook.getByRole("article").getByText("松林栈道", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await choose(app, "对话");
  const input = notebook.getByLabel("继续提问");
  await input.fill("在哪里拍照看落日？");
  await input.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  assert.equal(await input.inputValue(), "在哪里拍照看落日？");
  await input.press("Enter");
  await button(notebook, "查看引用《西岸的日落机位》").waitFor();
  await input.fill("松林湖怎么走？");
  await button(notebook, "发送示例消息").click();
  await button(notebook, "查看引用《松林湖环线徒步指南》").waitFor();
  await button(notebook, "露营带什么？").click();
  await button(notebook, "查看引用《两天一夜露营清单》").click();
  await button(notebook, "返回对话").click();
  await page.evaluate(() =>
    window.send({ type: "host:theme", theme: "dark", themeTokens: { "--primary": "#f7a0c0" } }),
  );
  await app.waitForFunction(() => window.mewvisApplication.getHost().theme === "dark");
  assert.equal(await style(notebook, "--primary"), "#85baff");
  await preset(app).click();
  await app.getByRole("option", { name: "宿主样式" }).click();
  assert.equal(await style(notebook, "--primary"), "#f7a0c0");
  await choose(app, "知识库");
  await button(notebook, "打开笔记《湖畔手记》").waitFor();
}

async function mobile(page, app) {
  await button(app, "打开导航").click();
  const dialog = app.getByRole("dialog");
  await dialog.waitFor();
  await page.setViewportSize({ width: 1024, height: 850 });
  await dialog.waitFor({ state: "detached" });
  await page.setViewportSize({ width: 320, height: 850 });
  await button(app, "试调样式").click();
  await dialog.getByLabel("正文字号").fill("18");
  await dialog.getByLabel("基准圆角").fill("16");
  await choose(dialog, "宽松");
  assert.equal(await dialog.getByRole("button", { name: /还原宿主样式/ }).count(), 0);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  await button(app, "深色").click();
  for (const width of [320, 375, 860]) {
    await page.setViewportSize({ width, height: 640 });
    if (width === 860) await app.getByRole("combobox", { name: /预览明暗模式/ }).waitFor();
    await checkPreviewTools(app);
    const bar = app.getByRole("group", { name: "预览工具" });
    const box = await bar.boundingBox();
    assert.ok(
      box.x >= 0 && box.x + box.width <= width && Math.abs(box.y + box.height - 640) < 1,
      "tools fit at the bottom",
    );
    const value = preset(app).locator('[data-slot="select-value"]');
    assert.match(await preset(app).getAttribute("aria-label"), /自定义/);
    assert.equal(await value.isVisible(), width < 860);
    if (width < 860) assert.ok(await value.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "preset label fits");
    const title = app.getByRole("heading", { name: "设计总览", level: 1 });
    assert.ok((await title.boundingBox()).height <= parseFloat(await style(title, "line-height")) + 1);
  }
  const mode = app.getByRole("combobox", { name: /预览明暗模式/ });
  for (const name of ["浅色", "深色"]) {
    await mode.click();
    await app.getByRole("option", { name, exact: true }).click();
    assert.ok((await mode.getAttribute("aria-label")).includes(name));
  }
  await page.setViewportSize({ width: 320, height: 850 });
  await button(app, "打开导航").waitFor();
  for (const name of [
    "色彩",
    "文字排版",
    "间距与尺寸",
    "圆角与阴影",
    "交互动效",
    "组件",
    "页面范例",
    "全部基础",
    "设计总览",
  ]) {
    await navigate(app, name);
    await dialog.waitFor({ state: "detached" });
    if (name === "组件") {
      await button(app, "打开导航").click();
      await button(dialog, "AI Elements").click();
      await dialog.waitFor({ state: "detached" });
      await openTile(app, "model-selector");
      const ai = app.locator('[data-component="model-selector"]');
      const picker = button(ai, "模型，DeepSeek");
      await picker.click();
      const option = app.getByRole("menuitemradio", { name: "Qwen3" });
      assert.ok((await option.boundingBox()).height >= 44);
      await option.click();
      await button(ai, "模型，Qwen3").waitFor();
      const menu = button(app, "打开导航");
      await menu.click();
      await button(dialog, "表单").click();
      await dialog.waitFor({ state: "detached" });
      await openTile(app, "settings-section");
      const preferences = app.locator('[data-scene="conversation-preferences"]');
      const firstLabel = await preferences.getByText("默认模型", { exact: true }).boundingBox();
      const firstSelect = await preferences.getByRole("combobox", { name: "默认模型" }).boundingBox();
      assert.ok(firstSelect.y >= firstLabel.y + firstLabel.height, "narrow settings stack controls under labels");
      await menu.click();
      await button(dialog, "表格与列表").click();
      await dialog.waitFor({ state: "detached" });
      for (const id of ["table", "data-table"]) {
        await openTile(app, id);
        const container = app.locator(".library-stage [data-slot=table-container]");
        assert.ok(await container.evaluate((node) => node.scrollWidth <= node.clientWidth + 1), id);
        if (id === "data-table") {
          assert.ok((await button(container, "编辑 Atlas Pro").boundingBox()).height >= 44);
          await checkbox(container, "选择Atlas Pro").click();
          await button(app, "下一页").click();
          await app.getByText("本页已选 0 项 · 另有 1 项未显示").waitFor();
        }
        await button(app, "后退").click();
      }
      await button(app, "打开导航").click();
      await button(dialog, "布局与页面结构").click();
      await dialog.waitFor({ state: "detached" });
      await openTile(app, "pane");
      const regions = app.locator('[data-component="pane"]');
      await selectRadio(regions, "AI 问答");
      await regions.getByText("卡片之间应该留多少空间？").waitFor();
      assert.ok(await regions.evaluate((node) => node.scrollWidth <= node.clientWidth + 1));
      await page.setViewportSize({ width: 1150, height: 850 });
      const handle = regions.getByRole("separator", { name: "调节右栏宽度" });
      await handle.scrollIntoViewIfNeeded();
      assert.ok(
        await handle.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          const y = rect.top + rect.height / 2;
          return [-20, 20].every((delta) => document.elementFromPoint(rect.left + delta, y) === el);
        }),
        "touches near either panel edge reach the drag handle",
      );
      await page.setViewportSize({ width: 320, height: 850 });
      await handle.waitFor({ state: "detached" });
      await button(app, "打开导航").click();
      await button(dialog, "反馈").click();
      await dialog.waitFor({ state: "detached" });
      await app.getByRole("heading", { name: "反馈", exact: true, level: 1 }).waitFor();
      await openTile(app, "progress");
      await button(app, "查看进度条代码").click();
      await app.locator(".library-code").waitFor();
      await button(app, "后退").click();
      await button(app, "查看空状态详情").click();
      const scenes = app.getByRole("radiogroup", { name: "空状态场景" });
      assert.ok(await scenes.evaluate((group) => group.scrollWidth <= group.clientWidth + 1));
      assert.ok(
        await scenes
          .locator("label")
          .evaluateAll((options) =>
            options.every(
              (el) => el.offsetWidth >= 44 && el.offsetHeight >= 44 && el.scrollWidth <= el.clientWidth + 1,
            ),
          ),
        "compact options keep touch targets and text inside the control",
      );
      await selectRadio(scenes, "加载失败");
      await button(app, "重新加载").waitFor();
      await button(app, "后退").click();
    }
    if (name === "页面范例") {
      await openTile(app, "applications");
      await app.getByRole("list", { name: "已安装应用" }).waitFor();
      await checkPageInsets(app);
      await button(app, "打开导航").click();
      await button(dialog, "分组设置").click();
      await dialog.waitFor({ state: "detached" });
      const swatches = app.locator(".appearance-swatch");
      assert.equal(await swatches.count(), 6);
      assert.ok(
        await swatches.evaluateAll((items) =>
          items.every((el) => el.offsetTop === items[0].offsetTop && el.offsetWidth >= 44 && el.offsetHeight >= 44),
        ),
        "theme colors fit on a single line with full touch targets",
      );
      await button(app, "打开导航").click();
      await button(dialog, "批量管理").click();
      await dialog.waitFor({ state: "detached" });
      await app.getByRole("list", { name: "知识库" }).waitFor();
      const touchTargets = app.locator(".pattern-tools button, .pattern-frame label:has(input[type=radio])");
      assert.ok(
        await touchTargets.evaluateAll((elements) =>
          elements.every((el) => el.offsetWidth >= 44 && el.offsetHeight >= 44),
        ),
        "touch targets fit narrow containers",
      );
      await selectRadio(app, "表格");
      const sort = await button(app.getByRole("table"), "名称").boundingBox();
      assert.ok(sort.width >= 44 && sort.height >= 44);
      await button(app, "新建知识库").click();
      await page.setViewportSize({ width: 740, height: 340 });
      const actions = dialog.locator('[data-slot="status-bar"]');
      const bounds = await actions.boundingBox();
      assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= 340, "landscape form actions remain visible");
      await button(dialog, "取消").click();
      await dialog.waitFor({ state: "detached" });
      await page.setViewportSize({ width: 320, height: 850 });
    }
    assert.ok(
      await app.evaluate(() =>
        [...document.querySelectorAll("main, .lab-toolbar, .lab-page")].every(
          (el) => el.scrollWidth <= el.clientWidth + 1,
        ),
      ),
      name,
    );
  }
  await page.evaluate(() =>
    window.send({
      type: "host:viewport",
      viewport: {
        fullscreen: false,
        immersive: false,
        safeArea: { top: 0, right: 0, left: 0, bottom: 0 },
      },
    }),
  );
  await app.waitForFunction(() => !window.mewvisApplication.getHost().viewport.fullscreen);
  assert.equal(await style(app.getByRole("heading", { name: "设计总览", level: 1 }), "color-scheme"), "dark");
}

for (const engine of browsers) {
  const browser = await playwright[engine].launch();
  try {
    for (const touch of [false, true]) {
      const page = await browser.newPage({
        viewport: { width: touch ? 320 : 1366, height: 850 },
        hasTouch: touch,
        reducedMotion: "reduce",
      });
      page.setDefaultTimeout(5000);
      const problems = [];
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("request", (request) => {
        if (/^https?:/.test(request.url())) problems.push(request.url());
      });
      const app = await mount(page);
      await (touch ? mobile(page, app) : desktop(page, app));
      assert.deepEqual(problems, []);
      assert.deepEqual(await page.evaluate(() => window.unexpected), []);
      await page.close();
      console.log(
        `${engine}: design system ${touch ? "mobile navigation and viewport" : "host tokens, samples and scoped previews"} passed`,
      );
    }
  } finally {
    await browser.close();
  }
}
