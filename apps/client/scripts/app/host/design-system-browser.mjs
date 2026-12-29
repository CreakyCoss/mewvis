import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { samples } from "../../../../applications/builtins/design-system-lab/main/library/catalog.ts";
import { studyGroups } from "../../../../applications/builtins/design-system-lab/main/compositions/catalog.ts";
import { sandboxDocument } from "./sandbox-fixture.mjs";

const playwright = await import(process.env.MEWVIS_PLAYWRIGHT_MODULE ?? "playwright");
const browsers = (process.env.MEWVIS_VIEW_TEST_BROWSERS ?? "chromium").split(",");
const root = new URL("../../../../applications/builtins/design-system-lab/dist/dsh/", import.meta.url);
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
assert.deepEqual(permissions, []);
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
const section = (app, label) => app.getByRole("region", { name: label + "预览" });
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
  const target = button(nav, name);
  if (!(await target.isVisible())) await button(nav, "设计基础").click();
  await target.click();
  const main = app.getByRole("main", { name, exact: true });
  await main.waitFor();
  await app.getByRole("heading", { level: 1 }).waitFor();
  assert.equal(await app.getByRole("dialog").count(), 0, name + " opens in the main pane");
}

async function checkGalleryLayout(app) {
  const rail = await app.getByRole("navigation", { name: "设计系统" }).boundingBox();
  const categories = await app.getByRole("group", { name: "组件分类" }).boundingBox();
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
  assert.ok(boxes[0].x + boxes[0].width < boxes[1].x, "the gallery starts with two columns");
  assert.ok(
    boxes.every((box) => box.titleBelow),
    "captions are below the live samples",
  );
  const filter = boxes.find((box) => box.id === "filter-bar");
  if (filter) assert.ok(filter.width > 2 * boxes[0].width, "the filter spans both columns");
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
}

async function checkGallery(page, app) {
  const example = (id) => app.locator(`[data-component="${id}"]`);
  const search = app.getByRole("textbox", { name: "搜索组件" });
  assert.equal(
    await app.locator("main").evaluate((el) => el.scrollTop),
    0,
    "examples do not scroll the gallery on mount",
  );
  const categories = app.getByRole("group", { name: "组件分类" });
  await app.getByRole("heading", { name: "通用", level: 1 }).waitFor();
  assert.equal(await app.locator("[data-component]").count(), 6);
  await checkGalleryLayout(app);
  await button(app, "后一天").click();
  assert.notEqual(await button(app, "回到今天").innerText(), "今天");
  await button(app, "回到今天").click();
  await button(app, "收藏笔记").click();
  assert.equal(await button(app, "收藏笔记").getAttribute("aria-pressed"), "true");
  assert.equal(await button(categories, "通用").getAttribute("aria-current"), "page");
  assert.equal(await app.locator(".library-grid pre").count(), 0);
  assert.equal(await button(app, "查看按钮代码").count(), 0, "the gallery only shows the preview and title");
  await button(app, "列表").click();
  await button(app, "查看按钮代码").click();
  await example("button").locator("pre").waitFor();
  await button(app, "返回").click();
  assert.equal(await button(app, "列表").getAttribute("aria-pressed"), "true");
  await button(app, "画廊").click();
  await page.keyboard.press("/");
  assert.ok(await search.evaluate((el) => el === document.activeElement));
  await search.fill("SearchInput");
  await search.press("Enter");
  await app.getByRole("heading", { name: "搜索框", exact: true }).waitFor();
  await button(app.locator(".library-related"), "组合输入框").click();
  await app.getByRole("heading", { name: "组合输入框", exact: true }).waitFor();
  await button(app, "返回").click();
  assert.equal(await search.inputValue(), "SearchInput");
  await button(app, "清空组件搜索").click();
  await button(categories, "表单").click();
  await button(app, "选择日期").click();
  const calendar = app.locator('[data-slot="popover-content"] [data-slot="calendar"]');
  await calendar.waitFor();
  await calendar.locator("button[data-day]").first().click();
  await calendar.waitFor({ state: "detached" });
  await button(app, "查看日历详情").click();
  await app.locator('.library-stage [data-slot="calendar"]').waitFor();
  await button(app, "返回").click();
  await button(categories, "全部组件").click();
  const ids = await app.locator("[data-component]").evaluateAll((items) => items.map((el) => el.dataset.component));
  assert.deepEqual(ids.sort(), samples.map(({ id }) => id).sort());
  const openLast = button(app, "查看" + samples.at(-1).title + "详情");
  await openLast.scrollIntoViewIfNeeded();
  const top = await app.locator("main").evaluate((el) => el.scrollTop);
  assert.ok(top > 0);
  await openLast.click();
  await button(app, "返回").click();
  assert.equal(await app.locator("main").evaluate((el) => el.scrollTop), top);
  assert.ok(await openLast.evaluate((el) => el === document.activeElement));
  await search.fill("AppearanceScope");
  await button(app, "切换局部外观").click();
  await app.getByText("陶土 · 浅色").waitFor();
  assert.equal(await style(button(app, "切换局部外观"), "color-scheme"), "light");
  assert.equal(await style(search, "color-scheme"), "dark");
  await search.fill("命令面板");
  await button(app, "查找命令").click();
  const command = app.getByRole("dialog", { name: "命令面板" }).getByRole("combobox");
  await command.fill("查找笔记");
  await command.press("Enter");
  await example("command").getByText("已选择「查找笔记」").waitFor();
  await search.fill("Alert Dialog");
  assert.equal(await app.locator("[data-component]").count(), 1);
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
  await button(zoom, "重置按钮组").click();
  await zoom.getByText("100%", { exact: true }).waitFor();
  await button(app, "返回").click();
  assert.equal(await search.inputValue(), "按钮组");
  await search.fill("未知控件");
  await button(app, "清除筛选").click();
  await button(categories, "反馈").click();
  assert.equal(await example("button").count(), 0);
  const progress = example("progress").getByRole("progressbar");
  await button(example("progress"), "+20%").click();
  assert.equal(await progress.getAttribute("aria-valuenow"), "80");
  await button(categories, "全部组件").click();
  await search.fill("滑块");
  await app.getByRole("slider", { name: "缩放比例" }).press("ArrowRight");
  await example("slider").getByText("85%", { exact: true }).waitFor();
  await search.fill("combobox");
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
    await button(example(id), label).click();
    const panel = app.locator(`[data-slot="${selector}"]`);
    await panel.waitFor();
    assert.equal(await style(panel, "--primary"), "#85baff");
    await page.keyboard.press("Escape");
    await panel.waitFor({ state: "detached" });
  }
  await button(app, "清空组件搜索").click();
  await button(categories, "通用").click();
  await button(app, "查看按钮详情").click();
}

async function checkCompositions(page, app) {
  await navigate(app, "组合组件");
  const categories = app.getByRole("group", { name: "组件分类" });
  const study = async (label) => {
    const back = button(app, "返回");
    if (await back.isVisible()) await back.click();
    if (label === "联动预览") return button(categories, label).click();
    await button(app, "查看" + label + "详情").click();
    const preview = button(app, "预览" + label);
    if ((await preview.getAttribute("aria-pressed")) !== "true") await preview.click();
  };
  const studies = studyGroups.flatMap((group) => group.items);
  await checkGalleryLayout(app);
  assert.deepEqual(
    await app.locator("[data-study]").evaluateAll((items) => items.map((item) => item.dataset.study)),
    studies.map((item) => item.name),
  );
  await button(categories, "输入与筛选").click();
  assert.equal(await app.locator("[data-study]").count(), 3);
  await button(app, "基础组件").click();
  await button(app, "组合组件").click();
  assert.equal(await button(categories, "输入与筛选").getAttribute("aria-current"), "page");
  await button(categories, "全部组件").click();
  await button(app, "查看筛选栏详情").click();
  await button(app, "查看筛选栏代码").click();
  assert.match(await app.locator("pre").innerText(), /initialFilters/);
  await button(app, "场景").click();
  await app.getByRole("searchbox", { name: "搜索知识库" }).fill("阅读");
  assert.equal(await app.locator(".proposal-library li").count(), 1);
  await button(app, "重置筛选栏").click();
  assert.equal(await app.locator(".proposal-library li").count(), 4);
  await study("联动预览");
  const search = app.getByRole("searchbox", { name: "搜索知识库" });
  await search.fill("山野");
  assert.equal(await app.locator(".proposal-library li").count(), 1);
  await search.press("Escape");
  assert.equal(await search.inputValue(), "");
  assert.equal(await search.evaluate((element) => element === document.activeElement), true);
  await choose(app, "团队");
  assert.equal(await app.locator(".proposal-library li").count(), 2);
  await button(app, "筛选与排序").click();
  await app.getByRole("menuitemcheckbox", { name: "只看收藏" }).click();
  assert.equal(await app.locator(".proposal-library li").count(), 1);
  await button(app, "收藏产品设计").click();
  await button(app, "清除筛选").click();
  assert.equal(await app.locator(".proposal-library li").count(), 4);

  await button(app, "新建知识库").click();
  const dialog = app.getByRole("dialog", { name: "新建知识库" });
  assert.equal(await style(dialog, "--primary"), "#85baff");
  const input = dialog.getByRole("textbox", { name: "知识库名称" });
  await button(dialog, "创建").click();
  await dialog.getByRole("alert").filter({ hasText: "请输入知识库名称" }).waitFor();
  await input.fill(" 山野手记 ");
  await dialog.getByRole("alert").filter({ hasText: "已有同名知识库" }).waitFor();
  await input.fill("临时手册");
  await dialog.getByRole("switch", { name: "加入收藏" }).click();
  await input.press("Enter");
  await button(dialog, "创建中").waitFor();
  assert.ok(await button(dialog, "取消").isDisabled());
  await page.keyboard.press("Escape");
  assert.ok(await dialog.isVisible(), "the pending form stays open");
  await dialog.waitFor({ state: "detached" });
  assert.equal(await button(app, "收藏临时手册").getAttribute("aria-pressed"), "true");
  await button(app, "重置示例").click();
  assert.equal(await app.locator(".proposal-library li").count(), 4);

  await study("分段选择");
  await app.getByRole("radio", { name: "全部" }).press("ArrowRight");
  await app.getByText("当前显示 6 篇笔记").waitFor();
  await study("设置项");
  const sync = app.getByRole("switch", { name: "自动同步" });
  const attachments = app.getByRole("switch", { name: "同步附件" });
  await attachments.click();
  await sync.click();
  assert.ok(await attachments.isDisabled());
  await sync.click();
  assert.equal(await attachments.getAttribute("aria-checked"), "true");
  await study("加载按钮");
  await app.getByRole("switch", { name: "模拟保存失败" }).click();
  await button(app, "保存更改").click();
  await button(app, "重试").click();
  await button(app, "已保存").waitFor();
  await study("空状态");
  await choose(app, "加载失败");
  await button(app, "重新加载").click();
  await app.getByText("已重新加载 4 个知识库").waitFor();
  await study("联动预览");
  assert.equal(await app.locator(".proposal-library li").count(), 4);
}

async function desktop(page, app) {
  await checkPreviewTools(app);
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
  await navigate(app, "设计总览");
  await page.setViewportSize({ width: 1120, height: 720 });
  const scenes = await app.locator(".lab-scenes").boundingBox();
  assert.ok(scenes.y < page.viewportSize().height / 2, "editing should keep component previews in view");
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
  await checkCompositions(page, app);
  await navigate(app, "基础组件");
  await checkGallery(page, app);
  await checkButtonStates(page, app);
  await choose(app, "禁用");
  assert.ok(await button(app, "保存草稿").isDisabled());
  await choose(app, "焦点");
  assert.equal(await style(button(app, "保存草稿"), "outline-width"), "2px");
  await button(app, "返回").click();
  await button(app, "全部组件").click();
  await button(app, "查看封面").click();
  assert.equal(await style(app.getByRole("dialog"), "--primary"), "#85baff");
  await page.keyboard.press("Escape");
  await app.getByRole("dialog").waitFor({ state: "hidden" });
  await button(app, "更多选项").click();
  await app.getByRole("menuitem", { name: "清空标题" }).click();
  await app.getByRole("alert").filter({ hasText: "请输入笔记标题" }).waitFor();
  await app.getByText("查看组件用法", { exact: true }).click();
  const example = await app.locator("pre").innerText();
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
  await navigate(app, "明暗对照");
  await choose(app, "表单");
  const light = section(app, "浅色");
  const dark = section(app, "深色");
  await light.getByLabel("标题", { exact: true }).fill("湖畔手记");
  assert.equal(await dark.getByLabel("标题", { exact: true }).inputValue(), "湖畔手记");
  await dark.getByLabel("正文", { exact: true }).fill("北岸木桥\n松林栈道");
  assert.equal(await light.getByLabel("正文", { exact: true }).inputValue(), "北岸木桥\n松林栈道");
  for (const [scope, scheme] of [
    [light, "light"],
    [dark, "dark"],
  ]) {
    const save = button(scope, "保存笔记");
    assert.equal(await style(save, "height"), "40px");
    assert.equal(await style(save, "color-scheme"), scheme);
    assert.equal(await style(save, "border-radius"), "13px");
  }
  await dark.getByLabel("标题", { exact: true }).press("Enter");
  await button(light, "打开笔记《湖畔手记》").click();
  await dark.getByRole("article").getByText("松林栈道", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await choose(app, "对话");
  const input = light.getByLabel("继续提问");
  await input.fill("在哪里拍照看落日？");
  await input.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  assert.equal(await input.inputValue(), "在哪里拍照看落日？");
  await input.press("Enter");
  await button(dark, "查看引用《西岸的日落机位》").waitFor();
  await input.fill("松林湖怎么走？");
  await button(light, "发送示例消息").click();
  await button(dark, "查看引用《松林湖环线徒步指南》").waitFor();
  await button(light, "露营带什么？").click();
  await button(dark, "查看引用《两天一夜露营清单》").click();
  await button(light, "返回对话").click();
  await page.evaluate(() =>
    window.send({ type: "host:theme", theme: "dark", themeTokens: { "--primary": "#f7a0c0" } }),
  );
  await app.waitForFunction(() => window.mewvisApplication.getHost().theme === "dark");
  assert.equal(await style(dark, "--primary"), "#85baff");
  await preset(app).click();
  await app.getByRole("option", { name: "宿主样式" }).click();
  assert.equal(await style(dark, "--primary"), "#f7a0c0");
  await choose(app, "知识库");
  await button(light, "打开笔记《湖畔手记》").waitFor();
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
  for (const name of [
    "色彩",
    "文字排版",
    "间距与尺寸",
    "圆角与阴影",
    "交互动效",
    "基础组件",
    "组合组件",
    "明暗对照",
    "设计总览",
  ]) {
    await navigate(app, name);
    await dialog.waitFor({ state: "detached" });
    if (name === "基础组件") {
      await button(app, "打开导航").click();
      await button(dialog, "反馈").click();
      await dialog.waitFor({ state: "detached" });
      await app.getByRole("heading", { name: "反馈", exact: true, level: 1 }).waitFor();
      await button(app, "列表").click();
      await button(app, "查看进度条代码").click();
      await app.locator(".library-code").waitFor();
      await button(app, "返回").click();
      await button(app, "画廊").click();
    }
    if (name === "组合组件") {
      await button(app, "查看表单弹窗详情").click();
      await button(app, "预览表单弹窗").click();
      await button(app, "新建知识库").click();
      await page.setViewportSize({ width: 740, height: 340 });
      const actions = dialog.locator('[data-slot="dialog-footer"]');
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
