import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { startTestServer } from "./server.mjs";

const { chromium } = await import(
  process.env.MEWVIS_PLAYWRIGHT_MODULE ?? "playwright"
);

test("theme, menus and dialogs stay inside the knowledge surface", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "knowledge-surface-"));
  const app = await startTestServer({
    configuration: { provider: "builtin", config: { directory } },
    port: 0,
  });
  t.after(async () => {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  });
  const browser = await chromium.launch({
    executablePath: process.env.MEWVIS_VIEW_TEST_CHROMIUM_EXECUTABLE,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ colorScheme: "light" });
  page.setDefaultTimeout(6000);
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  const workspace = page.locator(".knowledge-root");
  const dialog = workspace.getByRole("dialog");
  await page.goto(app.server.url);
  await button("新建知识库").waitFor();

  // Simulate a shell with its own stylesheet, independently interactive navigation
  // and a bounded content area inside a larger window.
  await page.evaluate(() => {
    const shell = document.createElement("button");
    shell.className = "knowledge-header";
    shell.textContent = "宿主导航";
    document.body.prepend(shell);
    document.body.classList.add("shell");
    const rules = new CSSStyleSheet();
    rules.replaceSync(`
      .shell input, .shell button { background: hotpink; }
      #root { width: 520px; height: 400px; }
    `);
    document.adoptedStyleSheets = [rules];
  });
  const shell = button("宿主导航");
  const create = button("新建知识库");
  await create.click();
  const field = dialog.getByLabel("知识库名称");
  await field.waitFor();
  assert.deepEqual(
    await workspace.locator(".knowledge-backdrop").boundingBox(),
    await workspace.boundingBox(),
  );
  assert.equal(
    await workspace.locator(".knowledge-stage").evaluate((s) => s.inert),
    true,
  );
  assert.equal(await field.evaluate((e) => e.matches(":focus")), true);
  const outside = await shell.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  assert.equal(outside, "rgb(255, 105, 180)");
  assert.notEqual(
    await field.evaluate((el) => getComputedStyle(el).backgroundColor),
    outside,
  );
  await shell.click({ trial: true });
  const colors = () =>
    dialog.evaluate((el) => {
      const style = getComputedStyle(el);
      return [style.color, style.backgroundColor];
    });
  const light = await colors();
  await page.emulateMedia({ colorScheme: "dark" });
  await page.locator("html.dark").waitFor();
  const dark = await colors();
  assert.notEqual(dark[0], light[0]);
  assert.notEqual(dark[1], light[1]);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.equal(await create.evaluate((e) => e.matches(":focus")), true);

  await create.click();
  await field.fill("资料");
  await button("创建知识库").click();
  await button("管理知识库").click();
  await button("资料的更多操作").click();
  const menu = workspace.getByRole("menu");
  await menu.waitFor();
  await shell.click({ trial: true });
  await menu.getByRole("menuitem", { name: "导入资料" }).click();
  await dialog.waitFor();
  assert.equal(
    await dialog.evaluate(
      (el) =>
        el.scrollWidth === el.clientWidth && el.scrollHeight > el.clientHeight,
    ),
    true,
  );
  await button("取消").click();
  await dialog.waitFor({ state: "detached" });
  assert.equal(
    await workspace.locator(".knowledge-stage").evaluate((s) => s.inert),
    false,
  );
});
