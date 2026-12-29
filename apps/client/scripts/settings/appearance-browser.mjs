import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { cp, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { build } from "vite";
import { startServer } from "../../../server/dist/server.js";
import { appearanceStorageKey } from "../../src/workbench/appearance/preferences.ts";
import { defaultAppearance } from "design-system/lib/appearance";

const playwright = await import(process.env.MEWVIS_PLAYWRIGHT_MODULE ?? "playwright");
const browsers = (process.env.MEWVIS_VIEW_TEST_BROWSERS ?? "chromium").split(",");
const root = await mkdtemp(join(tmpdir(), "mewvis-appearance-"));
const webRoot = join(root, "web");
const bundled = join(root, "bundled");
const button = (page, name) => page.getByRole("button", { name, exact: true });
const field = (page, name) => page.getByLabel(name, { exact: true });
const choose = (page, name) => page.getByRole("radiogroup").getByText(name, { exact: true }).click();
const saved = (page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key))?.settings ?? null, appearanceStorageKey);
const persisted = (db) => {
  const row = db.prepare("SELECT value_json FROM user_preferences WHERE key='appearance'").get();
  return row ? JSON.parse(row.value_json) : null;
};
const token = (locator, name = "--primary") =>
  locator.evaluate((el, name) => getComputedStyle(el).getPropertyValue(name).trim(), name);
const host = (page) => page.locator("html");
const lab = (page) => page.frameLocator('iframe[title="设计系统 应用界面"]');
const ready = (page) => button(page, "应用样式").waitFor();
const labReady = (page) => lab(page).locator(".lab-root[data-window-controls]").waitFor();
const apply = async (page) => {
  await Promise.all([
    page.waitForResponse((response) => response.url().endsWith("/api/commands/save_appearance_settings")),
    button(page, "应用样式").click(),
  ]);
  await page.locator("section[aria-busy=true][inert]").waitFor({ state: "detached" });
};

async function testBrowser(context, url, db) {
  const page = await context.newPage();
  const settings = url + "/#/settings/appearance";
  const designLab = url + "/#/apps/" + encodeURIComponent("@mewvis/design-system-lab");
  const preview = page.getByRole("region", { name: "实时预览" });
  await page.goto(url + "/#/settings");
  const link = page.getByRole("link", { name: "外观", exact: true });
  await link.click();
  await ready(page);
  assert.ok(await button(page, "应用样式").isDisabled());
  assert.equal(await saved(page), null);

  await button(page, "松青").click();
  await choose(page, "深色");
  assert.equal(await token(preview), "#76d2bd");
  assert.equal(await token(host(page)), "#5a56d6");
  await button(page.getByRole("group", { name: "外观操作" }), "取消").click();
  await link.click();
  await ready(page);
  assert.equal(await token(preview), "#5a56d6");
  assert.equal(await saved(page), null);

  // A trial belongs to its own editor. Only an explicit Apply updates the workbench.
  assert.equal(await page.getByRole("button", { name: /设计系统/ }).count(), 0);
  await button(page, "海蓝").click();
  await choose(page, "宽松");
  await choose(page, "深色");
  await field(page, "基准圆角").fill("7");
  assert.equal(await token(preview), "#85baff");
  assert.equal(await token(host(page)), "#5a56d6");
  assert.equal(await saved(page), null);
  assert.equal(persisted(db), null);
  await apply(page);
  const ocean = { ...defaultAppearance, scheme: "dark", preset: "ocean", overrides: { radius: 7, density: "relaxed" } };
  assert.equal(page.url(), settings);
  assert.deepEqual(await saved(page), ocean);
  assert.equal(await token(host(page)), "#85baff");
  assert.deepEqual(persisted(db), ocean);

  // Leave a different, unsaved draft behind and open the app through its own route.
  await button(page, "陶土").click();
  assert.equal(await token(preview), "#ffa887");
  await page.goto(designLab);
  await labReady(page);
  const app = lab(page);
  await button(app, "查看全部基础").click();
  await app.getByText("--primary · #85BAFF").waitFor();
  assert.deepEqual(await host(app).evaluate(() => Object.keys(window.mewvisApplication.getHost().appearance).sort()), [
    "applied",
    "systemMode",
  ]);
  assert.equal(await host(app).evaluate(() => "openAppearanceSettings" in window.mewvisApplication), false);
  await choose(app, "表单");
  const title = field(app.locator(".lab-scenes"), "标题");
  await title.waitFor();
  assert.equal(await token(title), "#85baff");
  await button(app, "试调样式").click();
  const radius = field(app, "基准圆角");
  assert.equal(await radius.inputValue(), "7");
  assert.equal(await app.getByText(/外观设置/).count(), 0);
  const appliedRadius = await token(host(page), "--radius");
  await radius.fill("5");
  const preset = app.getByRole("combobox", { name: "预览样式" });
  assert.match(await preset.getAttribute("aria-label"), /自定义/);
  assert.equal(await app.getByRole("button", { name: /仅预览|还原宿主样式/ }).count(), 0);
  assert.equal(await token(host(page), "--radius"), appliedRadius);
  assert.deepEqual(persisted(db), ocean);
  await preset.click();
  await app.getByRole("option", { name: "宿主样式" }).click();
  assert.equal(await radius.inputValue(), "7");
  await page.keyboard.press("Escape");
  await radius.waitFor({ state: "hidden" });
  assert.deepEqual(await saved(page), ocean);
  await title.fill("保留的示例笔记");
  const handle = await title.elementHandle();

  // New document and startup must paint the saved mode even on a light system.
  const other = await context.newPage();
  await other.goto(settings);
  await ready(other);
  assert.deepEqual(await other.evaluate(() => window.initialPaint), ["dark", "#85baff"]);
  assert.equal(await token(host(other)), "#85baff");
  const dark = field(other, "深色主色");
  await dark.fill("#12345678");
  await dark.blur();
  assert.ok(await button(other, "应用样式").isDisabled());
  await dark.press("Escape");
  assert.equal(await dark.inputValue(), "#85BAFF");
  await dark.fill("bad");
  await field(other, "浅色主色").fill("294775");
  assert.ok(await button(other, "应用样式").isDisabled());
  await dark.fill("#B8EAFA");
  await choose(other, "紧凑");
  // A real competing SQLite transaction makes the host save fail.
  db.exec("BEGIN IMMEDIATE");
  try {
    await apply(other);
    await other.getByRole("alert").filter({ hasText: "无法保存外观" }).waitFor();
    assert.deepEqual(persisted(db), ocean);
  } finally {
    db.exec("ROLLBACK");
  }
  assert.equal(await token(host(other)), "#85baff");
  assert.equal(await dark.inputValue(), "#B8EAFA");
  assert.deepEqual(await saved(page), ocean);
  // Block every open document's cache writes. Delivery must come from the host.
  for (const tab of [page, other])
    await tab.evaluate(() => {
      window.failWrite = true;
    });
  await apply(other);
  await other
    .getByText(/启动缓存不可用/)
    .first()
    .waitFor();
  assert.equal(persisted(db).overrides.dark, "#b8eafa");
  assert.equal(await token(host(other)), "#b8eafa");

  // Same mode, changed colors and density. The already open iframe and its demo data survive.
  await app.getByText("--primary · #B8EAFA").waitFor();
  assert.equal(await token(host(page)), "#b8eafa");
  assert.equal(await token(host(app), "--control-height"), "2rem");
  assert.equal(await handle.evaluate((input) => input.isConnected && input.value), "保留的示例笔记");
  assert.deepEqual(await saved(other), ocean);
  for (const tab of [page, other])
    await tab.evaluate(() => {
      window.failWrite = false;
    });
  await field(other, "浅色主色").fill("#FFFFFF");
  await other.getByText(/浅色主色调整为/).waitFor();
  await apply(other);
  await button(app, "试调样式").click();
  await app.locator('input[value="#FFFFFF"]').waitFor();
  assert.equal(await token(host(app)), "#b8eafa");
  assert.equal((await saved(other)).overrides.light, "#ffffff");

  const third = await context.newPage();
  await third.goto(settings);
  await ready(third);
  await button(third, "蔷薇").click();
  await button(other, "恢复默认").click();
  assert.equal(await token(host(other)), "#b8eafa");
  await apply(other);
  await button(third, "载入新样式").waitFor();
  assert.equal(await token(third.getByRole("region", { name: "实时预览" })), "#f7a0c0");
  await button(third, "载入新样式").click();
  assert.ok(await button(third, "应用样式").isDisabled());
  assert.deepEqual(await saved(third), defaultAppearance);
  assert.deepEqual(persisted(db), defaultAppearance);
  await app.getByText("--primary · #5A56D6").waitFor();
  assert.deepEqual(
    await host(other).evaluate((el) => [
      getComputedStyle(el).colorScheme,
      el.style.getPropertyValue("--primary"),
      el.style.getPropertyValue("--radius"),
    ]),
    ["light", "", ""],
  );

  await other.emulateMedia({ colorScheme: "dark" });
  await other.locator("html.dark").waitFor();
  assert.equal(await token(host(other)), "#a8a4ff");
  await choose(other, "浅色");
  await apply(other);
  await other.emulateMedia({ colorScheme: "light" });
  await other.emulateMedia({ colorScheme: "dark" });
  await button(other, "石墨").click();
  assert.equal(await token(other.getByRole("region", { name: "实时预览" })), "#34363d");
  await other.reload();
  await ready(other);
  assert.equal(await token(host(other)), "#5a56d6");
  assert.deepEqual(await other.evaluate(() => window.initialPaint), ["light", "#5a56d6"]);
  assert.ok(await button(other, "应用样式").isDisabled());
  assert.equal(await token(other.getByRole("region", { name: "实时预览" })), "#5a56d6");
  assert.deepEqual(await saved(other), { ...defaultAppearance, scheme: "light" });

  const narrow = await context.newPage();
  await narrow.setViewportSize({ width: 320, height: 740 });
  await narrow.goto(settings);
  await ready(narrow);
  assert.equal(await narrow.getByRole("button", { name: /设计系统/ }).count(), 0);
  await button(narrow, "陶土").click();
  await field(narrow, "正文字号").fill("18");
  await choose(narrow, "实时预览");
  await field(narrow, "标题").waitFor();
  const narrowPreview = narrow.getByRole("region", { name: "实时预览" });
  assert.equal(await token(narrowPreview), "#ae4d2f");
  assert.ok((await field(narrowPreview, "正文").inputValue()).trim());
  await narrowPreview.getByText("正文 18 px", { exact: true }).waitFor();
  assert.equal(await narrow.evaluate(() => document.documentElement.scrollWidth), 320);
  await choose(narrow, "样式设置");
  const actions = narrow.getByRole("group", { name: "外观操作" });
  const boxes = await Promise.all(["恢复默认", "取消", "应用样式"].map((name) => button(actions, name).boundingBox()));
  assert.ok(boxes.every((box) => box && box.x >= 0 && box.x + box.width <= 320 && Math.abs(box.y - boxes[0].y) < 1));
  await button(actions, "取消").click();
  assert.deepEqual(await saved(narrow), { ...defaultAppearance, scheme: "light" });

  // The narrow navigation and preview dialogs are local to the design system too.
  await narrow.goto(designLab);
  await labReady(narrow);
  const mobile = lab(narrow);
  await button(mobile, "打开导航").click();
  const dialog = mobile.getByRole("dialog");
  await dialog.waitFor();
  assert.equal(await dialog.getByText(/外观设置/).count(), 0);
  await narrow.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await button(mobile, "试调样式").click();
  await field(dialog, "基准圆角").fill("6");
  assert.equal(await dialog.getByText(/外观设置/).count(), 0);
  await narrow.goto(settings);
  await ready(narrow);
  assert.ok(await button(narrow, "应用样式").isDisabled());
  assert.deepEqual(persisted(db), { ...defaultAppearance, scheme: "light" });
}

async function testMigration(context, url, db) {
  const page = await context.newPage();
  const settings = url + "/#/settings/appearance";
  const legacy = { ...defaultAppearance, preset: "pine", scheme: "dark", overrides: { bodySize: 17 } };
  await page.addInitScript(
    ({ key, legacy }) => {
      if (window === window.top && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(legacy));
    },
    { key: appearanceStorageKey, legacy },
  );
  await page.goto(settings);
  await ready(page);
  assert.deepEqual(persisted(db), legacy);
  assert.deepEqual(await saved(page), legacy);
  assert.deepEqual(await page.evaluate(() => window.initialPaint), ["dark", "#76d2bd"]);
  await page.close();

  // A stale profile may paint its old theme initially, but must respect the database.
  const clean = await context.newPage();
  await clean.addInitScript(
    ({ key, stale }) => {
      if (window === window.top && !sessionStorage.firstVisit) {
        localStorage.setItem(key, JSON.stringify(stale));
        sessionStorage.firstVisit = "done";
      }
    },
    { key: appearanceStorageKey, stale: defaultAppearance },
  );
  await clean.goto(settings);
  await ready(clean);
  assert.deepEqual(await clean.evaluate(() => window.initialPaint), ["light", "#5a56d6"]);
  assert.equal(await token(host(clean)), "#76d2bd");
  assert.deepEqual(await saved(clean), legacy);
  assert.deepEqual(persisted(db), legacy);

  await clean.evaluate(() => localStorage.clear());
  await clean.reload();
  await ready(clean);
  assert.equal(await token(host(clean)), "#76d2bd");
  assert.deepEqual(await saved(clean), legacy);
}

async function testRecovery(context, url, db) {
  const settings = url + "/#/settings/appearance";
  const page = await context.newPage();
  // Reusing a browser origin with a new data directory may leave a newer startup cache.
  await page.addInitScript(
    ({ key, stale }) => {
      if (window !== window.top) return;
      localStorage.setItem("theme", "dark");
      localStorage.setItem(key, JSON.stringify({ settings: stale, updatedAt: Number.MAX_SAFE_INTEGER }));
    },
    { key: appearanceStorageKey, stale: { ...defaultAppearance, preset: "pine", scheme: "dark" } },
  );
  await page.goto(settings);
  await ready(page);
  assert.deepEqual(await page.evaluate(() => window.initialPaint), ["dark", "#76d2bd"]);
  assert.equal(await token(host(page)), "#5a56d6");
  assert.deepEqual(await saved(page), defaultAppearance);
  assert.equal(persisted(db), null);

  // Editing and even clicking Apply must leave the applied theme unchanged until commit.
  await button(page, "蔷薇").click();
  const write = Promise.withResolvers();
  await page.route(
    "**/api/commands/save_appearance_settings",
    async (route) => {
      await write.promise;
      await route.continue();
    },
    { times: 1 },
  );
  const saving = apply(page);
  try {
    await page.locator("section[aria-busy=true][inert]").waitFor({ state: "attached" });
    assert.equal(await token(host(page)), "#5a56d6");
    assert.equal(persisted(db), null);
    assert.deepEqual(await saved(page), defaultAppearance);
  } finally {
    write.resolve();
  }
  await saving;
  assert.equal(await token(host(page)), "#ae3869");
  assert.equal(persisted(db).preset, "rose");

  // A failed read keeps the current appearance. A late retry must not undo
  // a newer change received from another window while the request was pending.
  const other = await context.newPage();
  const get = "**/api/commands/get_appearance_settings";
  await other.route(get, (route) => route.fulfill({ status: 503, json: { error: { code: "SETTINGS_BUSY" } } }));
  await other.goto(settings);
  await ready(other);
  const retry = button(other, "重新读取");
  await retry.waitFor();
  assert.equal(await token(host(other)), "#ae3869");
  await other.unroute(get);
  const read = Promise.withResolvers();
  const previous = db.prepare("SELECT updated_at FROM user_preferences WHERE key='appearance'").get();
  const old = { settings: persisted(db), updatedAt: previous.updated_at };
  await other.route(
    get,
    async (route) => {
      await read.promise;
      await route.fulfill({ json: old });
    },
    { times: 1 },
  );
  const [request] = await Promise.all([other.waitForRequest(get), retry.click()]);
  try {
    await button(page, "海蓝").click();
    await apply(page);
    await retry.waitFor({ state: "detached" });
    assert.equal(await token(host(other)), "#2064be");
  } finally {
    read.resolve();
  }
  await (await request.response()).finished();
  await other.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await token(host(other)), "#2064be");
  assert.deepEqual(await saved(other), persisted(db));
}

async function testLegacyMode(context, url, db) {
  const page = await context.newPage();
  await page.addInitScript(() => {
    if (window === window.top) localStorage.setItem("theme", "dark");
  });
  await page.goto(url + "/#/settings/appearance");
  await ready(page);
  assert.deepEqual(persisted(db), { ...defaultAppearance, scheme: "dark" });
  assert.deepEqual(await saved(page), persisted(db));
  assert.deepEqual(await page.evaluate(() => window.initialPaint), ["dark", "#a8a4ff"]);
}

async function runCase(browser, cliPath, testCase) {
  const dataDir = await mkdtemp(join(root, "data-"));
  const server = await startServer({
    token: randomBytes(24).toString("hex"),
    port: 0,
    webRoot,
    runtime: {
      cliPath,
      dataDir,
      bundledApplicationsPath: bundled,
      bundledExtensionsPath: join(root, "extensions"),
      env: { HOME: join(root, "home"), PATH: process.env.PATH },
    },
  });
  const db = new DatabaseSync(join(dataDir, "config.db"));
  try {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 860 },
      colorScheme: "light",
      reducedMotion: "reduce",
    });
    const errors = [];
    context.setDefaultTimeout(10000);
    context.on("page", (page) => page.on("pageerror", (error) => errors.push(error.message)));
    await context.addInitScript((key) => {
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, value) {
        if (k === key && window.failWrite) throw new DOMException("Full", "QuotaExceededError");
        return setItem.call(this, k, value);
      };
      // Capture the splash before the gate removes it, without delaying initialization.
      const observer = new MutationObserver(() => {
        if (!document.querySelector(".startup-welcome")) return;
        const root = document.documentElement;
        window.initialPaint = [
          root.dataset.startupTheme,
          getComputedStyle(root).getPropertyValue("--startup-teal").trim(),
        ];
        observer.disconnect();
      });
      observer.observe(document, { childList: true, subtree: true });
    }, appearanceStorageKey);

    await testCase(context, server.url, db);
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    db.close();
    await server.close();
  }
}

try {
  await build({ logLevel: "error", build: { outDir: webRoot, emptyOutDir: true } });
  await mkdir(join(root, "home"));
  await mkdir(join(root, "extensions"));
  // Use the real bundled UI service next to an isolated, inert Agent entry point.
  const cliPath = join(root, "runtime.mjs");
  await cp(new URL("../../../server/test/support/fixtures/runtime.mjs", import.meta.url), cliPath);
  await cp(
    new URL("../../../../packages/app/host/dist/service.mjs", import.meta.url),
    join(root, "app-host/service.mjs"),
  );
  await cp(
    new URL("../../../applications/builtins/design-system-lab/dist/dsh/", import.meta.url),
    join(bundled, "design-system-lab"),
    { recursive: true },
  );

  for (const name of browsers) {
    const browser = await playwright[name].launch();
    try {
      await runCase(browser, cliPath, testBrowser);
      await runCase(browser, cliPath, testMigration);
      await runCase(browser, cliPath, testRecovery);
      await runCase(browser, cliPath, testLegacyMode);
      console.log(
        name,
        "appearance settings, database migration, cache recovery, independent previews and window sync passed",
      );
    } finally {
      await browser.close();
    }
  }
} finally {
  await rm(root, { recursive: true, force: true });
}
