import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build, preview } from "vite";
import { appearancePresets, contrastRatio } from "design-system/lib/appearance";

const playwright = await import(process.env.MEWVIS_PLAYWRIGHT_MODULE ?? "playwright");
const root = fileURLToPath(new URL("../../", import.meta.url));
const entry = "scripts/docs/appearance.html";
const outDir = await mkdtemp(join(tmpdir(), "mewvis-appearance-"));
const browsers = (process.env.MEWVIS_VIEW_TEST_BROWSERS ?? "chromium").split(",");
const standaloneTokens = await readFile(new URL(import.meta.resolve("design-system/tokens.css")), "utf8");

const css = (locator, property) =>
  locator.evaluate((element, key) => getComputedStyle(element).getPropertyValue(key).trim(), property);
const button = (root, name) => root.getByRole("button", { name, exact: true });
const panel = (page, mode) => page.locator(`[data-appearance-scope="${mode}"]`);
const choose = (page, name) => page.getByRole("radiogroup").getByText(name, { exact: true }).click();

// Read actual mixed colors, including the browser's conversion of OKLab to sRGB.
async function palette(scope) {
  return scope.evaluate((node) => {
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const probe = document.createElement("span");
    node.append(probe);
    const result = {};
    for (const key of [
      "primary",
      "primary-foreground",
      "primary-hover",
      "primary-pressed",
      "primary-border",
      "accent",
      "accent-foreground",
      "sidebar-primary",
      "sidebar-accent-foreground",
      "muted",
      "muted-foreground",
      "foreground",
      "card",
      "ring",
    ]) {
      probe.style.color = `var(--${key})`;
      ctx.fillStyle = getComputedStyle(probe).color;
      ctx.fillRect(0, 0, 1, 1);
      result[key] =
        "#" + [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((v) => v.toString(16).padStart(2, "0")).join("");
    }
    probe.remove();
    return result;
  });
}

async function checkPalette(scope, expected) {
  const colors = await palette(scope);
  if (expected) assert.equal(colors.primary, expected);
  assert.equal(colors.ring, colors.primary);
  assert.equal(colors["sidebar-primary"], colors.primary);
  assert.equal(colors["sidebar-accent-foreground"], colors["accent-foreground"]);
  for (const [fg, bg] of [
    ["primary", "muted"],
    ["primary-foreground", "primary"],
    ["primary-foreground", "primary-hover"],
    ["primary-foreground", "primary-pressed"],
    ["accent-foreground", "accent"],
    ["foreground", "card"],
    ["muted-foreground", "muted"],
  ]) {
    assert.ok(contrastRatio(colors[fg], colors[bg]) >= 4.5, `${fg} ${colors[fg]} on ${bg} ${colors[bg]}`);
  }
  return colors;
}

async function checkStandalone(page) {
  await page.setContent(`<style>${standaloneTokens}</style><button>示例</button>`);
  for (const mode of ["light", "dark"]) {
    await page.evaluate((mode) => {
      document.documentElement.dataset.theme = mode;
    }, mode);
    await checkPalette(page.locator("body"), appearancePresets.default[mode]);
    const metrics = await page.locator("button").evaluate((element) => {
      element.style.cssText =
        "height:var(--control-height);font-size:var(--text-label-size);line-height:var(--text-label-leading);border-radius:var(--radius-control)";
      const style = getComputedStyle(element);
      return [style.height, style.fontSize, style.lineHeight, style.borderRadius];
    });
    assert.deepEqual(metrics, ["36px", "14px", "20px", "8px"]);
  }
}

async function checkDesktop(page) {
  const light = panel(page, "light");
  const dark = panel(page, "dark");
  const title = light.getByLabel("标题", { exact: true });
  const save = button(light, "保存笔记");
  const host = page.locator("main");
  const original = await palette(host);
  const fieldBackground = await css(title, "background-color");
  assert.equal(await css(title, "height"), "36px");
  assert.equal(await css(save, "font-size"), "14px");
  assert.equal(await css(save, "border-radius"), "8px");
  assert.equal(await css(light.locator(".app-panel"), "border-radius"), "14px");
  await title.fill("山间的第一场雪");
  await button(light, "落日封面").click();
  await light.getByRole("switch").press("Space");
  for (const preset of Object.values(appearancePresets)) {
    await button(page, preset.name).click();
    await checkPalette(light, preset.light);
    await checkPalette(dark, preset.dark);
  }
  await button(page, "海蓝").click();
  await choose(page, "宽松");
  assert.equal(await css(title, "height"), "40px");
  assert.equal(await css(save, "height"), "40px");
  assert.equal(await css(title, "border-radius"), "6px");
  assert.equal(await css(light.locator(".app-panel"), "border-radius"), "11px");
  assert.equal(await css(host.locator("[data-slot=page-header-title]").first(), "font-size"), "18px");
  assert.equal(await dark.getByLabel("标题", { exact: true }).inputValue(), "山间的第一场雪");
  assert.equal(await button(dark, "落日封面").getAttribute("aria-pressed"), "true");
  assert.equal(await dark.getByRole("switch").getAttribute("aria-checked"), "false");
  assert.deepEqual(await palette(host), original);
  const ocean = await palette(light);
  for (const key of ["primary", "primary-hover", "primary-border", "accent"])
    assert.notEqual(original[key], ocean[key]);
  const background = () => css(save, "background-color");
  const rest = await background();
  await save.hover();
  const hover = await background();
  assert.notEqual(hover, rest);
  await page.mouse.down();
  assert.notEqual(await background(), hover);
  await page.mouse.move(0, 0);
  await page.mouse.up();

  await button(page, "深色宿主").click();
  assert.equal(await css(page.locator("aside"), "color"), "rgb(244, 244, 248)");
  assert.equal(await css(title, "background-color"), fieldBackground);
  assert.equal(parseFloat(await css(save, "transition-duration")), 0);
  await title.focus();
  assert.equal(await css(title, "outline-color"), "rgb(32, 100, 190)");
  assert.equal(await css(title, "outline-width"), "2px");
  assert.equal(await css(title, "outline-offset"), "3px");
  await page.getByLabel("基准圆角").fill("0");
  await page.getByLabel("正文字号").fill("18");
  await choose(page, "紧凑");
  assert.equal(await css(save, "border-radius"), "0px");
  assert.equal(await css(title, "font-size"), "17px");
  assert.equal(await css(save, "height"), "32px");
  const lightHex = page.getByLabel("浅色主色", { exact: true });
  await lightHex.fill("#zzzzzz");
  assert.equal(await lightHex.getAttribute("aria-invalid"), "true");
  assert.equal(await css(light, "--primary"), "#2064be");
  await lightHex.fill("ffffff");
  await page.getByLabel("选取深色主色", { exact: true }).fill("#000000");
  await checkPalette(light);
  await checkPalette(dark);
  assert.equal(await page.getByText("已校正主色").count(), 2);
  await button(page, "恢复默认").click();
  assert.deepEqual(await palette(light), original);
  assert.equal(await css(save, "height"), "36px");

  await save.click();
  await button(dark, "收藏《山间的第一场雪》").click();
  await button(light, "已收藏").click();
  await button(light, "打开笔记《山间的第一场雪》").click();
  await page.keyboard.press("Escape");
  await light.getByRole("region", { name: "山野手记" }).waitFor();
  assert.ok(await button(light, "打开笔记《山间的第一场雪》").evaluate((node) => node === document.activeElement));
  await choose(page, "对话");
  const composer = light.getByLabel("继续提问");
  await composer.focus();
  assert.equal(await css(composer, "outline-style"), "none");
  assert.equal(await css(light.locator("[data-slot=input-group]"), "outline-style"), "solid");
  assert.equal(await css(light.locator("[data-slot=input-group]"), "outline-width"), "2px");
  await button(light, "露营带什么？").click();
  await button(dark, "查看引用《两天一夜露营清单》").click();
  await button(light, "返回对话").click();

  await choose(page, "基础组件");
  assert.ok(await button(light, "查看封面").isDisabled());
  await light.getByLabel("标题", { exact: true }).fill("湖边的傍晚");
  await button(page, "陶土").click();
  for (const [scope, mode] of [
    [light, "light"],
    [dark, "dark"],
  ]) {
    const primary = appearancePresets.clay[mode];
    assert.equal(await css(scope.locator("[data-slot=page-header-title]"), "font-size"), "18px");
    assert.equal(await css(scope.locator("[data-slot=page-header-row]"), "min-height"), "88px");
    assert.equal(await css(button(scope, "更多选项"), "height"), "24px");
    assert.equal(await css(scope.getByRole("combobox"), "height"), "40px");
    await scope.getByRole("combobox").click();
    assert.equal(await css(scope.getByRole("listbox"), "--ring"), primary);
    await scope.getByRole("option", { name: mode === "light" ? "星夜" : "松林" }).click();
    await button(scope, "更多选项").click();
    assert.equal(await css(scope.getByRole("menu"), "--ring"), primary);
    await scope.getByRole("menuitemcheckbox").click();
    await button(scope, "查看封面").click();
    const dialog = scope.getByRole("dialog");
    assert.equal(await css(dialog, "--primary"), primary);
    assert.equal(await css(dialog, "color-scheme"), mode);
    assert.equal(await css(dialog, "padding-top"), "24px");
    await dialog.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await page.waitForFunction(() => document.activeElement?.getAttribute("data-slot") === "dialog-trigger");
  }
  await button(light, "更多选项").click();
  await light.getByRole("menuitem", { name: "清空标题" }).click();
  assert.equal(await dark.getByRole("alert").innerText(), "请输入笔记标题");
  assert.ok(await button(dark, "查看封面").isDisabled());
}

async function checkTouch(page) {
  const scope = panel(page, "light");
  const toggle = scope.getByRole("switch");
  for (const node of [button(scope, "保存笔记"), scope.getByLabel("标题", { exact: true })]) {
    assert.ok(parseFloat(await css(node, "height")) >= 44);
  }
  await toggle.scrollIntoViewIfNeeded();
  const box = await toggle.boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2 + 20, box.y + box.height / 2 - 20);
  assert.equal(await toggle.getAttribute("aria-checked"), "false");
  await button(page, "调整参数").click();
  await page.getByLabel("正文字号").fill("18");
  await page.getByLabel("基准圆角").fill("16");
  for (const scene of ["新建笔记", "知识库", "对话", "基础组件"]) {
    await choose(page, scene);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), scene);
  }
}

let server;
try {
  await build({ root, logLevel: "warn", build: { outDir, rollupOptions: { input: join(root, entry) } } });
  server = await preview({ root, build: { outDir }, preview: { host: "127.0.0.1", port: 0, strictPort: false } });
  const url = new URL(entry, server.resolvedUrls.local[0]).href;
  for (const name of browsers) {
    const browser = await playwright[name].launch();
    try {
      for (const touch of [false, true]) {
        const page = await browser.newPage({
          viewport: { width: touch ? 320 : 1320, height: 840 },
          hasTouch: touch,
          reducedMotion: "reduce",
        });
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.setDefaultTimeout(5000);
        if (!touch) await checkStandalone(page);
        await page.goto(url);
        await (touch ? checkTouch(page) : checkDesktop(page));
        assert.deepEqual(errors, []);
        await page.close();
        console.log(
          `${name}: ${touch ? "touch targets and narrow layouts" : "palettes, focus, components and scoped portals"} passed`,
        );
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server?.close();
  await rm(outDir, { recursive: true, force: true });
}
