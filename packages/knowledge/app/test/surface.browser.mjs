import assert from "node:assert/strict";
import { mkdtemp, rm, mkdir, readdir } from "node:fs/promises";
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
  await button("选择知识库").click();
  await workspace.getByRole("menuitem", { name: "管理知识库" }).click();
  await button("资料的更多操作").click();
  const menu = workspace.getByRole("menu");
  await menu.waitFor();
  await shell.click({ trial: true });
  await menu.getByRole("menuitem", { name: "编辑信息" }).click();
  await dialog.getByLabel("知识库名称").waitFor();
  const bounds = await workspace.boundingBox();
  const edit = await dialog.boundingBox();
  assert.ok(
    Math.abs(edit.x + edit.width / 2 - bounds.x - bounds.width / 2) < 1,
  );
  assert.ok(
    Math.abs(edit.y + edit.height / 2 - bounds.y - bounds.height / 2) < 1,
  );
  assert.equal(await button("保存修改").isDisabled(), true);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.equal(
    await button("资料的更多操作").evaluate((el) => el.matches(":focus")),
    true,
  );
  const manager = workspace.getByRole("region", { name: "管理知识库" });
  assert.equal(
    await manager.evaluate((el) => el.scrollWidth === el.clientWidth),
    true,
  );
  await manager.getByRole("button", { name: "导入文档" }).click();
  await dialog.waitFor();
  assert.equal(
    await dialog.evaluate(
      (el) =>
        el.scrollWidth === el.clientWidth && el.scrollHeight > el.clientHeight,
    ),
    true,
  );
  await button("更多选项").click();
  await dialog.getByRole("combobox", { name: "遇到重复资料" }).click();
  await workspace.getByRole("option", { name: "更新重复资料" }).waitFor();
  await page.keyboard.press("Escape");
  await workspace.getByRole("listbox").waitFor({ state: "detached" });
  assert.equal(await dialog.count(), 1);
  await button("取消").click();
  await dialog.waitFor({ state: "detached" });
  assert.equal(await manager.isVisible(), true);
  assert.equal(
    await workspace.locator(".knowledge-stage").evaluate((s) => s.inert),
    false,
  );
});

test("directory selection only fills the form and the last active profile and base reopen", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "knowledge-setup-"));
  const directory = join(root, "资料目录");
  await mkdir(directory);
  let picks = 0;
  const app = await startTestServer({
    configDirectory: join(root, "config"),
    directoryPicker: async () => (++picks === 1 ? null : directory),
    port: 0,
  });
  t.after(async () => {
    await app.close();
    await rm(root, { recursive: true, force: true });
  });
  const browser = await chromium.launch({
    executablePath: process.env.MEWVIS_VIEW_TEST_CHROMIUM_EXECUTABLE,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1050, height: 740 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(6000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const menu = (name) => page.getByRole("menuitem", { name, exact: true });
  const choose = (name) =>
    page.getByRole("menuitemradio", { name, exact: true }).click();
  const capture = async (name) => {
    if (process.env.MEWVIS_TEST_SCREENSHOTS)
      await page.screenshot({
        path: join(process.env.MEWVIS_TEST_SCREENSHOTS, name + ".png"),
        animations: "disabled",
      });
  };
  await page.goto(app.server.url);
  const directoryField = page.getByLabel(/数据目录/);
  await directoryField.fill("/existing");
  assert.equal(picks, 0);
  assert.equal(await page.getByLabel("分块大小").count(), 0);
  await button("高级设置").click();
  await page.getByLabel("分块大小").waitFor();
  await button("高级设置").click();
  await button("选择目录").click();
  await page
    .getByRole("button", { name: "选择目录", disabled: false })
    .waitFor();
  assert.equal(await directoryField.inputValue(), "/existing");
  await button("选择目录").click();
  await page
    .getByRole("button", { name: "选择目录", disabled: false })
    .waitFor();
  assert.equal(await directoryField.inputValue(), directory);
  assert.deepEqual(await readdir(directory), []);
  await page.getByLabel("显示名称").fill("本地资料");
  await button("保存并继续").click();
  for (const name of ["旧资料", "团队资料"]) {
    if (name === "旧资料") await button("新建知识库").click();
    else {
      await button("选择知识库").click();
      await menu("新建知识库").click();
    }
    await page.getByLabel("知识库名称").fill(name);
    await button("创建知识库").click();
    await button("选择知识库").getByText(name).waitFor();
  }
  await button("导入文档").click();
  const dialog = page.getByRole("dialog");
  assert.ok((await dialog.textContent()).includes("团队资料"));
  assert.equal(await dialog.getByRole("combobox").count(), 0);
  await capture("import");
  await page.getByRole("tab", { name: "粘贴文本" }).click();
  await page.getByLabel("文档标题").fill("员工休假制度");
  await page
    .getByLabel("正文")
    .fill(
      "## 年假与调休\n员工可在内部平台查询年假余额。\n\n## 申请流程\n请在休假前提交申请，并与同事确认交接安排。",
    );
  await button("开始导入").click();
  const doc = page.getByRole("heading", { name: "员工休假制度" });
  await doc.waitFor();
  await button("关闭提示").click();
  await capture("reader");
  await button("任务").click();
  await page.getByRole("heading", { name: "最近任务" }).waitFor();
  await page.getByRole("button", { name: "详情" }).first().waitFor();
  await doc.waitFor();
  await capture("tasks");
  await button("关闭任务").click();
  await button("切换供应商连接").click();
  await menu("管理供应商").click();
  await button("新增连接").click();
  await dialog.getByRole("combobox", { name: "供应商" }).click();
  await page.getByRole("option", { name: "只读示例" }).click();
  assert.equal(await directoryField.count(), 0);
  await button("保存并切换").click();
  await page.getByLabel("检索问题").waitFor();
  assert.equal(await button("导入文档").count(), 0);
  await page.reload();
  await button("切换供应商连接").getByText("只读示例").waitFor();
  await button("切换供应商连接").click();
  await choose("本地资料");
  await doc.waitFor();
  await page.reload();
  await doc.waitFor();
  await page.setViewportSize({ width: 480, height: 670 });
  await page.emulateMedia({ colorScheme: "dark" });
  await button("检索").click();
  const query = page.getByLabel("检索问题");
  await query.fill("年假");
  await query.press("Enter");
  await page.locator(".knowledge-hit").first().click();
  await query.waitFor({ state: "detached" });
  await page.locator(".knowledge-document mark").first().waitFor();
  await capture("narrow");
  assert.deepEqual(errors, []);
});

test("manager actions target the chosen row and preserve the active workspace", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "knowledge-manager-"));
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
  const page = await browser.newPage({
    viewport: { width: 1050, height: 740 },
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const button = (name, scope = page) =>
    scope.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog");
  const manager = page.getByRole("region", { name: "管理知识库" });
  const search = page.getByLabel("搜索知识库");
  const row = (name) => manager.getByRole("row").filter({ hasText: name });
  const create = async (name) => {
    await button("新建知识库").click();
    await dialog.getByLabel("知识库名称").fill(name);
    await button("创建知识库", dialog).click();
    await dialog.waitFor({ state: "detached" });
  };
  await page.goto(app.server.url);
  await create("阅读库");
  await button("选择知识库").getByText("阅读库").waitFor();
  await button("检索").click();
  await page.getByLabel("检索问题").fill("需要保留的问题");
  await button("选择知识库").click();
  await page.getByRole("menuitem", { name: "管理知识库" }).click();
  await create("归档库");
  await row("归档库").waitFor();
  await search.fill("归档");
  const upload = button("导入文档", row("归档库"));
  await upload.click();
  await dialog.getByText("导入到「归档库」").waitFor();
  assert.equal(await page.locator(".knowledge-management").count(), 1);
  await button("取消", dialog).click();
  assert.equal(await search.inputValue(), "归档");
  await upload.click();
  await page.getByRole("tab", { name: "粘贴文本" }).click();
  const initialWidth = (await dialog.boundingBox()).width;
  await dialog.getByLabel("文档标题").fill("归档说明");
  await page.locator(".knowledge-backdrop").click({ position: { x: 6, y: 6 } });
  assert.equal(await dialog.count(), 1);
  await dialog.getByLabel("正文").fill("这份资料只应进入归档库。");
  assert.equal((await dialog.boundingBox()).width, initialWidth);
  await button("预览正文").click();
  await dialog.getByRole("heading", { name: "内容预览" }).waitFor();
  await button("开始导入", dialog).click();
  await row("归档库").getByText("可检索").waitFor();
  await page
    .getByRole("status")
    .filter({ hasText: "「归档库」导入文档已完成" })
    .waitFor();
  assert.equal(await search.inputValue(), "归档");
  await upload.click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "归档附件.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("第二份文件。"),
  });
  await button("开始导入", dialog).click();
  await row("归档库")
    .locator("td:nth-child(2)")
    .filter({ hasText: "2" })
    .waitFor();
  await button("归档库的更多操作").click();
  await page.getByRole("menuitem", { name: "编辑信息" }).click();
  await dialog.getByLabel("知识库名称").fill("归档库修订版");
  await page.locator(".knowledge-backdrop").click({ position: { x: 6, y: 6 } });
  assert.equal(await dialog.count(), 1);
  await button("保存修改", dialog).click();
  await row("归档库修订版").waitFor();
  assert.equal(await search.inputValue(), "归档");
  await button("清空搜索").click();
  await row("阅读库").getByText("当前").waitFor();
  await button("返回工作台").click();
  assert.equal(
    await page.getByLabel("检索问题").inputValue(),
    "需要保留的问题",
  );
  await button("选择知识库").getByText("阅读库").waitFor();
  await page.getByText("导入第一份文档").waitFor();
  await button("选择知识库").click();
  await page.getByRole("menuitem", { name: "管理知识库" }).click();
  await button("打开", row("归档库修订版")).click();
  await button("选择知识库").getByText("归档库修订版").waitFor();
  await button("归档说明").waitFor();
  await button("归档附件.txt").waitFor();
  assert.deepEqual(errors, []);
});
