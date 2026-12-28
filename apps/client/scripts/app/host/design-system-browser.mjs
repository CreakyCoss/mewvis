import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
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

async function navigate(app, name) {
  const menu = button(app, "打开导航");
  if (await menu.isVisible()) await menu.click();
  await button(app.getByRole("navigation", { name: "设计系统" }), name).click();
  await app.getByRole("heading", { name, exact: true, level: 1 }).waitFor();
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

async function desktop(page, app) {
  const tools = button(app, "试调样式");
  const bounds = await tools.boundingBox();
  assert.ok(bounds.y >= viewport.safeArea.top);
  assert.ok(bounds.x + bounds.width <= page.viewportSize().width - viewport.safeArea.right);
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
  await app.getByRole("combobox", { name: "预览样式" }).click();
  await app.getByRole("option", { name: "海蓝" }).click();
  await tools.click();
  await choose(app, "宽松");
  await app.getByLabel("正文字号").fill("17");
  await app.getByLabel("基准圆角").fill("16");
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
  await navigate(app, "基础组件");
  await checkButtonStates(page, app);
  await choose(app, "禁用");
  assert.ok(await button(app, "保存草稿").isDisabled());
  await choose(app, "焦点");
  assert.equal(await style(button(app, "保存草稿"), "outline-width"), "2px");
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
  await button(app, "仅预览，点击还原宿主样式").click();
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
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  await button(app, "深色").click();
  for (const name of ["色彩", "文字排版", "间距与尺寸", "圆角与阴影", "交互动效", "基础组件", "明暗对照", "设计总览"]) {
    await navigate(app, name);
    await dialog.waitFor({ state: "detached" });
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
