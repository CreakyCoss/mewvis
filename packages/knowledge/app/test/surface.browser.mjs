import assert from "node:assert/strict";
import { mkdtemp, rm, mkdir, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { defineKnowledgeProvider } from "@mewvis/knowledge-sdk";
import {
  searchFetch,
  searchProvider,
} from "../../service/test/http-search.mjs";
import { providerOptions, startTestServer } from "./server.mjs";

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
  const dialog = workspace.locator(
    ".knowledge-backdrop:not([inert]) > .knowledge-dialog:not(.knowledge-manager)",
  );
  await page.goto(app.server.url);
  await button("管理知识库").waitFor();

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
  await button("管理知识库").click();
  const create = button("新建知识库");
  await create.click();
  const field = dialog.getByLabel("知识库名称");
  await field.waitFor();
  assert.deepEqual(
    await workspace.locator(".knowledge-backdrop").last().boundingBox(),
    await workspace.boundingBox(),
  );
  assert.equal(
    await workspace.locator(".knowledge-stage").evaluate((s) => s.inert),
    true,
  );
  assert.equal(await field.evaluate((e) => e.matches(":focus")), true);
  assert.equal(await workspace.locator(".knowledge-backdrop").count(), 2);
  assert.equal(
    await workspace
      .locator(".knowledge-manager")
      .evaluate((el) => el.parentElement.inert),
    true,
  );
  assert.equal(await workspace.locator(".knowledge-manager").isVisible(), true);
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
  await dialog.getByRole("button", { name: "仅创建", exact: true }).click();
  await dialog.waitFor({ state: "detached" });
  await button("资料的更多操作").click();
  const menu = workspace.getByRole("menu");
  await menu.waitFor();
  await shell.click({ trial: true });
  await menu.getByRole("menuitem", { name: "删除知识库" }).waitFor();
  await menu.getByRole("menuitem", { name: "重建索引" }).click();
  await dialog.getByRole("heading", { name: "重建知识库索引" }).waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.ok(
    await button("资料的更多操作").evaluate((el) => el.matches(":focus")),
  );
  await button("资料的更多操作").click();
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
  assert.equal(
    await manager.getByRole("button", { name: /导入|上传/ }).count(),
    0,
  );
  await page.keyboard.press("Shift+Tab");
  assert.ok(
    await button("打开资料").evaluate((el) => el.matches(":focus-visible")),
  );
  await page.keyboard.press("Enter");
  await manager.waitFor({ state: "detached" });
  await button("导入文档").click();
  await dialog.getByText("导入到「资料」").waitFor();
  assert.equal(await workspace.locator(".knowledge-backdrop").count(), 1);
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
  assert.equal(
    await button("导入文档").evaluate((e) => e.matches(":focus")),
    true,
  );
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
    serviceOptions: { fetch: searchFetch },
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

  const capture = async (name) => {
    if (process.env.MEWVIS_TEST_SCREENSHOTS)
      await page.screenshot({
        path: join(process.env.MEWVIS_TEST_SCREENSHOTS, name + ".png"),
        animations: "disabled",
      });
  };
  await page.goto(app.server.url);
  const directoryField = page.getByLabel(/本地存储目录/);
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
  assert.equal(await page.getByLabel("连接备注名").count(), 0);
  await capture("first");
  await page.getByLabel("知识库名称").fill("旧资料");
  await button("仅创建").click();
  await button("选择知识库").click();
  await button("新建知识库").click();
  await page
    .locator(".knowledge-base-dialog")
    .getByLabel("知识库名称")
    .fill("团队资料");
  await button("创建并导入文档").click();
  await page.getByRole("dialog").getByText("导入到「团队资料」").waitFor();
  assert.equal(await page.locator(".knowledge-manager").count(), 0);
  assert.equal(
    await page.locator(".knowledge-picker strong").innerText(),
    "团队资料",
  );
  await button("稍后导入").click();
  await button("选择知识库").getByText("团队资料").waitFor();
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
  const tasks = page.getByRole("complementary", { name: "任务" });
  const summary = tasks.getByRole("button", { name: /导入文档/ }).first();
  await summary.getByText("员工休假制度").waitFor();
  const assertTaskAlignment = async () => {
    const centers = await summary.evaluate((row) =>
      [
        ".knowledge-job-marker",
        ".knowledge-job-summary",
        "time",
        ".knowledge-job-toggle",
      ].map((selector) => {
        const box = row.querySelector(selector).getBoundingClientRect();
        return box.y + box.height / 2;
      }),
    );
    assert.ok(Math.max(...centers) - Math.min(...centers) < 1);
  };
  await assertTaskAlignment();
  await tasks.getByRole("heading", { name: "今天" }).waitFor();
  assert.doesNotMatch(await summary.innerText(), /失败 0|跳过 0/);
  assert.equal(await summary.getAttribute("aria-expanded"), "false");
  const pane = await page.locator(".knowledge-reader-pane").boundingBox();
  assert.ok(pane.x + pane.width <= (await tasks.boundingBox()).x + 1);
  await summary.click();
  await tasks.getByText("成功", { exact: true }).waitFor();
  assert.equal(await summary.getAttribute("aria-expanded"), "true");
  await button("刷新任务").click();
  const copyId = button("复制任务 ID");
  await copyId.waitFor();
  await doc.waitFor();
  await capture("tasks");
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    }),
  );
  await copyId.click();
  const manualId = tasks.locator(".knowledge-job-detail code");
  const expectedId = await manualId.innerText();
  assert.ok(expectedId);
  await page.evaluate(() => delete navigator.clipboard);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await copyId.click();
  await button("已复制任务 ID").waitFor();
  assert.equal(await summary.getAttribute("aria-expanded"), "true");
  assert.equal(await manualId.count(), 0);
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    expectedId,
  );
  await page.setViewportSize({ width: 320, height: 640 });
  await assertTaskAlignment();
  const copyBox = await tasks.locator(".knowledge-job-copy").boundingBox();
  const timeBox = await summary.locator("time").boundingBox();
  assert.ok(copyBox.x + copyBox.width <= timeBox.x);
  assert.ok(
    Math.abs(
      copyBox.y + copyBox.height / 2 - (timeBox.y + timeBox.height / 2),
    ) < 1,
  );
  assert.equal(
    await tasks.evaluate((el) => el.scrollWidth <= el.clientWidth),
    true,
  );
  await summary.click();
  assert.equal(await tasks.locator(".knowledge-job-detail").count(), 0);
  assert.equal(await tasks.locator(".knowledge-job-copy").count(), 0);
  await page.setViewportSize({ width: 800, height: 640 });
  await button("收起任务栏").click({ position: { x: 10, y: 10 } });
  await tasks.waitFor({ state: "detached" });
  await page.setViewportSize({ width: 1050, height: 740 });
  await button("任务").click();
  await button("关闭任务").click();
  await button("选择知识库").click();
  await button("管理连接").click();
  await button("连接已有服务").click();
  assert.equal(await page.getByText("只读示例").count(), 0);
  await button("HTTP 检索").click();
  await page.getByLabel("连接备注名").fill("行政服务");
  const { endpoint, serviceId, baseId, baseName } = searchProvider.config;
  await page.getByLabel("检索地址").fill(endpoint);
  await page.getByLabel("服务 ID").fill(serviceId);
  await page.getByLabel("知识库 ID").fill(baseId);
  await page.getByLabel("知识库名称").fill(baseName);
  assert.equal(await directoryField.count(), 0);
  await button("连接并查看知识库").click();
  await button("打开团队手册").waitFor();
  const limitedRow = page
    .getByRole("listitem")
    .filter({ has: button("打开团队手册") });
  await limitedRow.getByText("仅检索").waitFor();
  assert.deepEqual(await limitedRow.getByRole("button").allTextContents(), [
    "打开",
  ]);
  assert.equal(
    await button("打开团队资料").getAttribute("aria-current"),
    "true",
  );
  assert.equal(await button("打开团队手册").getAttribute("aria-current"), null);
  assert.equal(await button("团队手册的更多操作").count(), 0);
  assert.equal(
    await page
      .locator(".knowledge-document-heading")
      .innerText()
      .then((text) => text.includes("员工休假制度")),
    true,
  );
  await capture("manager");
  await button("新建知识库").click();
  await page.locator(".knowledge-save-target").getByText("保存到").waitFor();
  assert.equal(await page.getByRole("combobox", { name: "保存到" }).count(), 0);
  await page.keyboard.press("Escape");
  await button("管理连接").click();
  await capture("sources");
  await button("行政服务的连接状态").click();
  await page.getByRole("heading", { name: "连接状态" }).waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("heading", { name: "管理连接" }).waitFor();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 375, height: 720 });
  await capture("mobile");
  assert.equal(
    await page
      .locator(".knowledge-catalog-scroll")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
    true,
  );
  await page.setViewportSize({ width: 1050, height: 740 });
  await page.getByLabel("按来源筛选").click();
  await page.getByRole("option", { name: "本机" }).click();
  assert.equal(await button("打开团队手册").count(), 0);
  await page.getByLabel("按来源筛选").click();
  await page.getByRole("option", { name: "全部来源" }).click();
  await page.getByLabel("搜索知识库").fill("团队");
  await button("打开团队资料").waitFor();
  await button("打开团队手册").click();
  await page.getByRole("heading", { name: "知识库检索" }).waitFor();
  await page.getByLabel("检索问题").fill("报销");
  await button("检索").click();
  await page.getByText("差旅报销说明").waitFor();
  assert.equal(await button("导入文档").count(), 0);
  assert.equal(await button("打开文档").count(), 0);
  await page.getByLabel("检索问题").fill("报销 请假");
  await button("检索").click();
  await page.getByText("员工请假流程").waitFor();
  assert.equal(await page.locator(".knowledge-hit mark").count(), 2);
  await capture("excerpts");
  await page.getByRole("combobox", { name: "按来源筛选" }).click();
  await page.getByRole("option", { name: "员工请假流程" }).click();
  assert.equal(await page.locator(".knowledge-hit").count(), 1);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await button("复制").click();
  await button("已复制").waitFor();
  assert.ok(
    (await page.evaluate(() => navigator.clipboard.readText())).includes(
      "请假",
    ),
  );
  await page.keyboard.press("Escape");
  await page.getByRole("heading", { name: "知识库检索" }).waitFor();
  await page.getByLabel("检索问题").fill("查无此词");
  await button("检索").click();
  await page.getByText("没有找到相关片段").waitFor();
  await button("清空检索").click();
  await page.reload();
  await page.getByRole("heading", { name: "知识库检索" }).waitFor();
  await capture("limited");
  await button("选择知识库").click();
  await button("打开团队手册").waitFor();
  assert.equal(
    await button("打开团队手册").getAttribute("aria-current"),
    "true",
  );
  assert.equal(await button("打开团队资料").getAttribute("aria-current"), null);
  await button("打开团队资料").click();
  await doc.waitFor();
  await page.reload();
  await doc.waitFor();
  await page.setViewportSize({ width: 480, height: 670 });
  await page.emulateMedia({ colorScheme: "dark" });
  await button("检索知识库").click();
  const query = page.getByLabel("检索问题");
  await query.waitFor();
  assert.ok(await query.evaluate((input) => input === document.activeElement));
  assert.equal(await page.locator(".knowledge-documents").count(), 0);
  await query.fill("年假");
  await query.press("Enter");
  await page.locator(".knowledge-hit button").first().click();
  await query.waitFor({ state: "detached" });
  await page.locator(".knowledge-document mark").first().waitFor();
  assert.deepEqual(
    await page.locator(".knowledge-document mark").allTextContents(),
    ["员工可在内部平台查询年假余额。"],
  );
  await page.locator(".knowledge-document").getByText("申请流程").waitFor();
  await capture("narrow");
  assert.deepEqual(errors, []);
});

test("originals fill the workspace and switch between rendered Markdown and the unchanged file", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "knowledge-original-"));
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
  const button = (name) => page.getByRole("button", { name, exact: true });
  const name = "员工手册-年度课程报销流程及年度津贴使用须知.md";
  const markdown = [
    "# 课程报销",
    "可报销 **3000 元**，申请编号 `EDU-28`。",
    "## 申请流程",
    "3. 创建报销单\n4. 附上凭证",
    "> 财务审核通过后发放。",
    "| 类型 | 报销比例 |\n| --- | ---: |\n| 线上课程 | 80% |",
    "```js\nconst payment = Math.min(price * 0.8, limit);\n```",
    "- [x] 提交申请",
    "![课程图片](https://example.com/course.png)",
  ].join("\n\n");
  await page.goto(app.server.url);
  await page.getByLabel("知识库名称").fill("员工手册");
  await button("仅创建").click();
  await button("导入文档").first().click();
  await page
    .getByRole("dialog")
    .locator('input[type="file"]')
    .setInputFiles({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(markdown),
    });
  await button("开始导入").click();
  await button("查看原件").click();
  const reader = page.getByRole("dialog", { name, exact: true });
  const body = reader.locator(".knowledge-original-body");
  await body.getByRole("heading", { level: 1, name: "课程报销" }).waitFor();
  assert.deepEqual(
    await reader.boundingBox(),
    await page.locator(".knowledge-root").boundingBox(),
  );
  assert.equal(await body.locator("strong").textContent(), "3000 元");
  assert.equal(await body.locator("ol").getAttribute("start"), "3");
  assert.equal(
    await body.locator("blockquote").innerText(),
    "财务审核通过后发放。",
  );
  assert.equal(
    await body
      .getByRole("cell", { name: "80%" })
      .evaluate((el) => getComputedStyle(el).textAlign),
    "right",
  );
  assert.equal(await body.getByRole("checkbox").isChecked(), true);
  assert.equal(await body.locator("img").count(), 0);
  assert.equal(
    await body.getByRole("link", { name: "课程图片" }).getAttribute("href"),
    "https://example.com/course.png",
  );
  await page.setViewportSize({ width: 375, height: 650 });
  await page.emulateMedia({ colorScheme: "dark" });
  for (const el of [reader, body, body.locator("pre")]) {
    assert.equal(
      await el.evaluate((node) => node.scrollWidth <= node.clientWidth),
      true,
    );
  }
  await button("源码").click();
  assert.equal(await body.locator("pre").textContent(), markdown);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    button("下载原件").click(),
  ]);
  assert.equal(download.suggestedFilename(), name);
  assert.equal(await readFile(await download.path(), "utf8"), markdown);
  await button("预览").click();
  await body.locator("pre code").waitFor();
  await page.keyboard.press("Escape");
  await reader.waitFor({ state: "detached" });
  assert.ok(
    await button("查看原件").evaluate((el) => document.activeElement === el),
  );
});

test("managing libraries preserves the reader and importing requires opening the library", async (t) => {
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
  const dialog = page.locator(
    ".knowledge-backdrop:not([inert]) > .knowledge-dialog:not(.knowledge-manager)",
  );
  const manager = page.getByRole("region", { name: "管理知识库" });
  const search = page.getByLabel("搜索知识库");
  const row = (name) => manager.getByRole("listitem").filter({ hasText: name });
  const create = async (name) => {
    await button("新建知识库").click();
    await dialog.getByLabel("知识库名称").fill(name);
    await button("仅创建", dialog).click();
    await dialog.waitFor({ state: "detached" });
  };
  await page.goto(app.server.url);
  await page.getByLabel("知识库名称").fill("阅读库");
  await button("仅创建").click();
  await button("使用示例文档").click();
  await button("开始导入", dialog).click();
  await button("选择知识库").getByText("阅读库").waitFor();
  await page.getByRole("heading", { name: "知识库使用示例" }).waitFor();
  await page.keyboard.press("Control+k");
  await page.waitForFunction(() =>
    document.activeElement.hasAttribute("data-knowledge-query"),
  );
  await page.getByLabel("检索问题").fill("需要保留的问题");
  await page.keyboard.press("Escape");
  await button("选择知识库").click();
  await create("归档库");
  await row("归档库").waitFor();
  assert.equal(
    await manager.getByRole("button", { name: /导入|上传/ }).count(),
    0,
  );
  await search.fill("归档");
  assert.equal(await row("归档库").getByRole("button").count(), 2);
  assert.equal(await button("打开归档库").innerText(), "打开");
  const more = button("归档库的更多操作");
  assert.equal(await more.innerText(), "");
  await more.click();
  const menu = page.getByRole("menu");
  await menu.waitFor();
  assert.deepEqual(await menu.getByRole("menuitem").allInnerTexts(), [
    "编辑信息",
    "重建索引",
    "删除知识库",
  ]);
  await menu.getByRole("menuitem", { name: "编辑信息" }).click();
  await dialog.getByLabel("知识库名称").fill("归档库修订版");
  await page
    .locator(".knowledge-backdrop")
    .last()
    .click({ position: { x: 6, y: 6 } });
  assert.equal(await dialog.count(), 1);
  await button("保存修改", dialog).click();
  await row("归档库修订版").waitFor();
  assert.equal(await search.inputValue(), "归档");
  assert.equal(await manager.locator('[aria-current="true"]').count(), 0);
  await button("清空搜索").click();
  await row("阅读库").locator('[aria-current="true"]').waitFor();
  await page.keyboard.press("Escape");
  await button("检索知识库").click();
  assert.equal(
    await page.getByLabel("检索问题").inputValue(),
    "需要保留的问题",
  );
  await page.keyboard.press("Escape");
  await button("选择知识库").getByText("阅读库").waitFor();
  await page.getByRole("heading", { name: "知识库使用示例" }).waitFor();
  await button("选择知识库").click();
  await button("打开归档库修订版", row("归档库修订版")).click();
  await manager.waitFor({ state: "detached" });
  await button("选择知识库").getByText("归档库修订版").waitFor();
  const upload = button("导入文档").first();
  await upload.click();
  await dialog.getByText("导入到「归档库修订版」").waitFor();
  assert.equal(await page.locator(".knowledge-manager").count(), 0);
  await button("取消", dialog).click();
  await button("选择知识库").getByText("归档库修订版").waitFor();
  await upload.click();
  await page.getByRole("tab", { name: "粘贴文本" }).click();
  const initialWidth = (await dialog.boundingBox()).width;
  await dialog.getByLabel("文档标题").fill("归档说明");
  await page
    .locator(".knowledge-backdrop")
    .last()
    .click({ position: { x: 6, y: 6 } });
  assert.equal(await dialog.count(), 1);
  await dialog
    .getByLabel("正文")
    .fill("这份资料只应进入归档库。\n\n- 📂 存档\n\n> 核对文件编号。");
  assert.equal((await dialog.boundingBox()).width, initialWidth);
  await button("预览正文").click();
  await dialog.getByRole("heading", { name: "内容预览" }).waitFor();
  await button("开始导入", dialog).click();
  await button("归档说明").waitFor();
  await page
    .getByRole("status")
    .filter({ hasText: "「归档库修订版」导入文档已完成" })
    .waitFor();
  await upload.click();
  const attachment =
    "第二份文件。" + "前置说明。".repeat(32) + "核对文件类型。";
  await page.locator('input[type="file"]').setInputFiles({
    name: "归档附件.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(attachment),
  });
  await button("开始导入", dialog).click();
  await button("归档附件.txt").waitFor();
  await button("选择知识库").click();
  await row("阅读库").getByText("1 份文档").waitFor();
  await row("归档库修订版").getByText("2 份文档").waitFor();
  await row("归档库修订版").locator('[aria-current="true"]').waitFor();
  await page.keyboard.press("Escape");
  await button("归档说明").waitFor();
  await page.getByRole("button", { name: /归档附件.txt/ }).waitFor();
  const filter = page.getByLabel("筛选文档名");
  await filter.fill("附件");
  assert.equal(await button("归档说明").count(), 0);
  await button("收起文档列表").click();
  await page.keyboard.press("Meta+k");
  const query = dialog.getByLabel("检索问题");
  assert.equal(await query.inputValue(), "");
  await query.fill("核对文件");
  await query.press("Enter");
  const excerpt = dialog
    .locator(".knowledge-hit")
    .filter({ hasText: "归档附件" });
  const preview = excerpt.locator(".knowledge-hit-text");
  await preview.locator("mark").first().waitFor();
  assert.ok((await preview.innerText()).startsWith("…"));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await button("复制", excerpt).click();
  await button("已复制", excerpt).waitFor();
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    attachment,
  );
  await excerpt.locator("button").first().click();
  await page.locator(".knowledge-document mark").first().waitFor();
  assert.deepEqual(
    await page.locator(".knowledge-document mark").allTextContents(),
    ["核对文件类型。"],
  );
  await button("查看原件").click();
  assert.equal(
    await dialog.locator(".knowledge-original-text").textContent(),
    attachment,
  );
  await page.keyboard.press("Escape");
  assert.deepEqual(
    await page.locator(".knowledge-document mark").allTextContents(),
    ["核对文件类型。"],
  );
  await button("检索知识库").click();
  await dialog.getByRole("combobox", { name: "按来源筛选" }).click();
  await page.getByRole("option", { name: "归档说明" }).click();
  await dialog.locator(".knowledge-hit button").first().click();
  await page.locator(".knowledge-document blockquote mark").first().waitFor();
  assert.deepEqual(
    await page.locator(".knowledge-document mark").allTextContents(),
    ["核对文件编号。"],
  );
  await page.getByRole("heading", { name: "归档说明" }).waitFor();
  assert.equal(
    await page.locator(".knowledge-document .knowledge-list-line").innerText(),
    "📂 存档",
  );
  await button("展开文档列表").click();
  assert.equal(await filter.inputValue(), "附件");
  assert.equal(await button("归档说明").count(), 0);
  await button("检索知识库").click();
  assert.equal(await query.inputValue(), "核对文件");
  assert.equal(await dialog.locator(".knowledge-hit").count(), 1);
  await dialog
    .locator(".knowledge-hit.is-selected")
    .getByText("归档说明")
    .waitFor();
  await page.keyboard.press("Escape");
  await filter.press("Escape");
  await button("归档说明").waitFor();
  assert.deepEqual(errors, []);
});

test("create and import waits for the new library on a later page without bases.get", async (t) => {
  const bases = [{ id: "first", name: "已有资料", state: "ready" }];
  const imports = [];
  const app = await startTestServer({
    ...providerOptions(() =>
      defineKnowledgeProvider({
        serviceId: "paged",
        capabilities: { limits: { maxPageSize: 1 } },
        handlers: {
          "bases.list"({ cursor }, { capabilities }) {
            return {
              items: [{ ...bases[cursor ? 1 : 0], capabilities }],
              nextCursor: !cursor && bases.length > 1 ? "next" : null,
            };
          },
          "bases.create"({ name }, { capabilities }) {
            const base = { id: "second", name, state: "empty", capabilities };
            bases.push(base);
            return base;
          },
          "documents.list"() {
            return { items: [], nextCursor: null };
          },
          "documents.import"({ knowledgeBaseId }) {
            imports.push(knowledgeBaseId);
            const now = new Date().toISOString();
            return {
              id: "task",
              kind: "import",
              knowledgeBaseId,
              state: "succeeded",
              progress: { processed: 1, total: 1, skipped: 0, failed: 0 },
              createdAt: now,
              updatedAt: now,
            };
          },
        },
      }),
    ),
    port: 0,
  });
  t.after(() => app.close());
  const browser = await chromium.launch({
    executablePath: process.env.MEWVIS_VIEW_TEST_CHROMIUM_EXECUTABLE,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(app.server.url);
  await button("选择知识库").getByText("已有资料").waitFor();
  await button("选择知识库").click();
  await button("新建知识库").click();
  await page.getByLabel("知识库名称").fill("新资料");
  await button("创建并导入文档").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("导入到「新资料」").waitFor();
  assert.equal(
    await page.locator(".knowledge-picker strong").innerText(),
    "新资料",
  );
  await dialog.getByLabel("正文").fill("仅属于新资料的正文。");
  await button("开始导入").click();
  await dialog.waitFor({ state: "detached" });
  assert.deepEqual(imports, ["second"]);
  await button("选择知识库").getByText("新资料").waitFor();
});

test("same-name bases on separate connections keep their files, reader and actions isolated", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "knowledge-scopes-"));
  const directories = [join(root, "alpha"), join(root, "bravo")];
  for (const path of directories) await mkdir(path);
  const app = await startTestServer({
    configDirectory: join(root, "config"),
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
    viewport: { width: 1140, height: 760 },
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name, scope = page) =>
    scope.getByRole("button", { name, exact: true });
  const connect = async (name, path) => {
    await page.getByLabel("连接备注名").fill(name);
    await page.getByLabel(/数据目录/).fill(path);
    await button("使用此目录").click();
  };
  const manager = page.locator(".knowledge-manager");
  const dialog = page.locator(
    ".knowledge-backdrop:not([inert]) > .knowledge-dialog:not(.knowledge-manager)",
  );
  const title = page.locator(".knowledge-document-heading h1");
  await page.goto(app.server.url);
  await page.getByLabel(/本地存储目录/).fill(directories[0]);
  await page.getByLabel("知识库名称").fill("项目归档");
  await button("仅创建").click();
  await page.locator(".knowledge-first-import input[type=file]").setInputFiles({
    name: "项目说明.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("这是资料一的第一份文件。"),
  });
  await button("开始导入", dialog).click();
  await title.getByText("项目说明", { exact: true }).waitFor();
  await page.getByLabel("筛选文档名").fill("项目");
  await button("管理知识库").click();
  await button("管理连接").click();
  await button("添加本地目录").click();
  await connect("资料二", directories[1]);
  await manager.getByLabel("按来源筛选").waitFor();
  await page.keyboard.press("Escape");
  await manager.waitFor({ state: "detached" });
  assert.equal(await title.innerText(), "项目说明");
  assert.equal(await page.getByLabel("筛选文档名").inputValue(), "项目");
  await button("管理知识库").click();
  await button("新建知识库", manager).click();
  await dialog.getByLabel("保存到").click();
  await page.getByRole("option", { name: /资料二/ }).click();
  await dialog.getByLabel("知识库名称").fill("项目归档");
  await dialog.getByLabel(/描述/).fill("外部项目");
  assert.equal(await page.locator(".knowledge-notice:visible").count(), 0);
  if (process.env.MEWVIS_TEST_SCREENSHOTS)
    await page.screenshot({
      path: join(process.env.MEWVIS_TEST_SCREENSHOTS, "location.png"),
    });
  await button("创建并导入文档", dialog).click();
  await dialog.getByText(/导入到「项目归档」.*资料二/).waitFor();
  assert.equal(await manager.count(), 0);
  assert.equal(
    await page.locator(".knowledge-picker strong").innerText(),
    "项目归档",
  );
  assert.match(
    await page.locator(".knowledge-picker small").innerText(),
    /资料二/,
  );
  assert.equal(await page.locator(".knowledge-backdrop").count(), 1);
  await dialog.getByRole("tab", { name: "粘贴文本" }).click();
  await dialog.getByLabel("文档标题").fill("另一份说明");
  await dialog.getByLabel("正文").fill("这份文件只在资料二里。");
  await button("开始导入", dialog).click();
  await title.getByText("另一份说明", { exact: true }).waitFor();
  assert.equal(await page.getByLabel("筛选文档名").inputValue(), "");
  await button("导入文档").first().click();
  await dialog.getByText(/导入到「项目归档」.*资料二/).waitFor();
  await page.keyboard.press("Escape");
  await button("管理知识库").click();
  const first = manager.getByRole("listitem").filter({ hasText: "本机" });
  const second = manager.getByRole("listitem").filter({ hasText: "资料二" });
  await first.getByText("1 份文档").waitFor();
  await second.getByText("1 份文档 · 外部项目").waitFor();
  await second.locator('[aria-current="true"]').waitFor();
  await second.locator(".knowledge-current-mark").waitFor();
  assert.equal(await first.locator(".knowledge-current-mark").count(), 0);
  assert.equal(
    await manager.getByRole("button", { name: /导入|上传/ }).count(),
    0,
  );
  await button("管理连接", manager).click();
  await button("资料二的连接设置").click();
  assert.equal(
    await dialog.getByLabel(/数据目录/).inputValue(),
    directories[1],
  );
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await manager.getByLabel("搜索知识库").fill("项目归档");
  const matches = button("打开项目归档", manager);
  await matches.nth(1).waitFor();
  assert.equal(await matches.count(), 2);
  assert.equal(await manager.locator('[aria-current="true"]').count(), 1);
  assert.equal(await manager.getByText("当前打开", { exact: true }).count(), 0);
  await button("打开项目归档", first).click();
  await title.getByText("项目说明", { exact: true }).waitFor();
  assert.equal(
    await page.locator(".knowledge-document-list > button").count(),
    1,
  );
  await button("导入文档").first().click();
  await dialog.getByText(/导入到「项目归档」.*本机/).waitFor();
  await page.keyboard.press("Escape");
  await button("文档操作").click();
  await page.getByRole("menuitem", { name: "替换文档" }).click();
  await dialog.getByText(/导入到「项目归档」.*本机/).waitFor();
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "项目说明.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("本机的项目说明已修订。"),
  });
  await button("确认替换", dialog).click();
  const reader = page.locator(".knowledge-document");
  await reader.getByText("本机的项目说明已修订。").waitFor();
  await button("管理知识库").click();
  await first.getByText("1 份文档").waitFor();
  await button("打开项目归档", second).click();
  await title.getByText("另一份说明", { exact: true }).waitFor();
  await reader.getByText("这份文件只在资料二里。").waitFor();
  assert.equal(
    await page.locator(".knowledge-document-list > button").count(),
    1,
  );
  assert.equal(await page.getByLabel("筛选文档名").inputValue(), "");
  assert.deepEqual(errors, []);
});

test("first use discovers existing libraries without saving a connection or duplicating a base", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "knowledge-discovery-"));
  const directory = join(root, "工作资料");
  await mkdir(directory);
  const app = await startTestServer({
    configDirectory: join(root, "config"),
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
    viewport: { width: 1040, height: 740 },
  });
  page.setDefaultTimeout(5000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const saved = [];
  page.on("request", (req) => {
    if (
      req.url().endsWith("/api/knowledge/connections") &&
      req.postDataJSON()?.action === "create"
    )
      saved.push(req.postDataJSON().name);
  });
  await page.goto(app.server.url);
  const path = page.getByLabel(/本地存储目录/);
  await page.getByLabel("知识库名称").fill("归档手册");
  await path.fill(directory);
  await button("创建并导入文档").click();
  await page.getByText("导入到「归档手册」").waitFor();
  await button("稍后导入").click();
  await button("选择知识库").click();
  await button("管理连接").click();
  await button("本机的连接设置").click();
  await button("移除记录").click();
  await button("确认移除").click();
  await path.waitFor();
  const files = await readdir(directory);
  await path.fill(directory);
  await page.getByText(/此目录已有 1 个知识库/).waitFor();
  assert.deepEqual(saved, ["本机"]);
  assert.deepEqual(await readdir(directory), files);
  if (process.env.MEWVIS_TEST_SCREENSHOTS)
    await page.screenshot({
      path: join(process.env.MEWVIS_TEST_SCREENSHOTS, "existing.png"),
    });
  await button("查看已有知识库").click();
  await button("打开归档手册").waitFor();
  assert.equal(await page.locator(".knowledge-base-row").count(), 1);
  assert.deepEqual(saved, ["本机", "本机"]);
  await button("打开归档手册").click();
  await button("选择知识库").getByText("归档手册").waitFor();
});

test("a first remote connection opens its existing search library without creating a local profile", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "knowledge-first-remote-"));
  const app = await startTestServer({
    configDirectory: root,
    serviceOptions: { fetch: searchFetch },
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
  const page = await browser.newPage({ viewport: { width: 860, height: 720 } });
  page.setDefaultTimeout(5000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(app.server.url);
  await button("连接已有服务").click();
  await button("HTTP 检索").click();
  const { endpoint, serviceId, baseId, baseName } = searchProvider.config;
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("检索地址").fill(endpoint);
  await dialog.getByLabel("服务 ID").fill(serviceId);
  await dialog.getByLabel("知识库 ID").fill(baseId);
  await dialog.getByLabel("知识库名称").fill(baseName);
  await button("连接并查看知识库").click();
  await button("打开团队手册").waitFor();
  assert.equal(await button("新建知识库").count(), 0);
  assert.equal(await button("导入到团队手册").count(), 0);
  assert.equal(
    await page.getByRole("combobox", { name: "按来源筛选" }).count(),
    0,
  );
  await button("打开团队手册").click();
  await page.getByRole("heading", { name: "知识库检索" }).waitFor();
});
