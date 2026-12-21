import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { fork } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Knowledge } from "@mewvis/knowledge-sdk";
import { startServer } from "../../../server/dist/server.js";
import { testPort } from "../../../server/test/support/port.mjs";

const { chromium } = await import(process.env.MEWVIS_PLAYWRIGHT_MODULE ?? "playwright");
const root = await mkdtemp(join(tmpdir(), "knowledge-browser-"));
const token = randomBytes(32).toString("hex");
// The managed service's same-origin web login is independent of the host's client token.
const webToken = randomBytes(32).toString("hex");
process.env.KNOWLEDGE_API_TOKEN = webToken;
const host = await startServer({
  token,
  port: 0,
  webRoot: fileURLToPath(new URL("../../dist/", import.meta.url)),
  runtime: {
    cliPath: fileURLToPath(new URL("../../../server/test/support/fixtures/runtime.mjs", import.meta.url)),
    dataDir: root,
  },
});
const secret = randomBytes(32).toString("hex");
const standalone = fork(
  new URL("../../../../packages/knowledge/app/dist/standalone/cli.js", import.meta.url),
  ["--port", "0", "--headless", "--config-dir", join(root, "other"), "--client-origin", host.url],
  { env: { ...process.env, KNOWLEDGE_API_TOKEN: secret }, execArgv: [], silent: true },
);
const exited = once(standalone, "exit");
const command = async (name, args = {}) =>
  (
    await fetch(host.url + "/api/commands/" + name, {
      method: "POST",
      headers: { authorization: "Bearer " + token },
      body: JSON.stringify(args),
    })
  ).json();
const status = () => command("get_knowledge_service_status");
async function seed(endpoint, token, name) {
  const client = await Knowledge.connect({ endpoint, token });
  try {
    await client.connections.create({ provider: "mock", name, config: {} });
  } finally {
    await client.close();
  }
}
let browser;
try {
  const [{ url }] = await once(standalone, "message", { signal: AbortSignal.timeout(8000) });
  await seed(url, secret, "远程示例");
  browser = await chromium.launch({ headless: true, executablePath: process.env.MEWVIS_VIEW_TEST_CHROMIUM_EXECUTABLE });
  const page = await browser.newPage({ viewport: { width: 1152, height: 780 } });
  page.setDefaultTimeout(8000);
  const requests = [];
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (req) => requests.push(req.url()));
  const click = (name) => page.getByRole("button", { name, exact: true }).click();
  const wait = (text) => page.getByText(text, { exact: true }).first().waitFor({ state: "visible" });
  const capture = async (name) => {
    if (process.env.MEWVIS_TEST_SCREENSHOTS)
      await page.screenshot({ animations: "disabled", path: join(process.env.MEWVIS_TEST_SCREENSHOTS, name + ".png") });
  };
  try {
    await page.goto(host.url + "/#/knowledge");
    const nav = page.getByRole("navigation", { name: "主导航" });
    const openPage = () => nav.getByTitle("新知识库").click();
    const connectionReads = () =>
      requests.filter((address) => address.endsWith("/get_knowledge_service_connection")).length;
    const expectWorkspace = async () => {
      await page.getByText(/^(本地|已有)服务已连接$/).waitFor();
      await page.getByRole("button", { name: "服务设置", exact: true }).waitFor();
      await page.locator(".knowledge-ui").first().waitFor();
      assert.equal(new URL(page.url()).hash, "#/knowledge-base");
      assert.equal(await page.getByRole("button", { name: "打开知识库", exact: true }).count(), 0);
    };
    const settings = page.getByRole("dialog", { name: "服务设置" });
    const openSettings = async () => {
      await click("服务设置");
      await settings.waitFor();
      assert.equal(new URL(page.url()).hash, "#/knowledge-base");
    };
    await nav.getByTitle("知识库", { exact: true }).waitFor();
    const titles = await nav.locator("a").evaluateAll((links) => links.map((link) => link.title));
    assert.equal(titles[titles.indexOf("知识库") + 1], "新知识库");
    assert.ok(!requests.some((address) => address.endsWith("/get_knowledge_service_status")));
    await openPage();
    await wait("开始使用知识库");
    await capture("new");
    await click("体验示例知识库");
    await page.getByLabel("搜索示例文档").fill("交付");
    await click("设计规范");
    await page.keyboard.press("Escape");
    assert.equal((await status()).settings.mode, "disabled");
    await click("启动选项");
    const portInput = page.getByLabel("本机端口");
    assert.equal(await portInput.inputValue(), "4318");
    assert.equal(await page.getByRole("switch").isChecked(), false);
    assert.equal(await page.locator(".knowledge-ui").count(), 0);
    await page.keyboard.press("Escape");
    await click("输入地址");
    await page.getByLabel("服务地址").fill(url + "/invalid-path");
    await click("保存并连接");
    await page.getByRole("alert").waitFor();
    assert.equal(await page.getByLabel("服务地址").inputValue(), url + "/invalid-path");
    assert.equal((await status()).settings.mode, "disabled");
    await page.keyboard.press("Escape");
    await click("启动选项");
    await portInput.fill("0");
    assert.equal(await portInput.evaluate((el) => el.validity.rangeUnderflow), true);
    const port = await testPort();
    await portInput.fill(String(port));
    await click("保存并启动");
    await expectWorkspace();
    await wait("添加供应商连接");
    assert.equal(await page.getByRole("dialog").count(), 0);
    assert.equal(connectionReads(), 1);
    await page.goBack();
    await page.getByPlaceholder("搜索知识库").waitFor();
    await page.goForward();
    await expectWorkspace();
    await wait("添加供应商连接");
    await nav.getByTitle("知识库", { exact: true }).click();
    await page.getByPlaceholder("搜索知识库").waitFor();
    await openPage();
    await expectWorkspace();
    await wait("添加供应商连接");
    assert.equal(connectionReads(), 1, "route changes reuse the host workspace");
    // A cached document releases the SDK session on pagehide and reconnects on restore.
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
    await page.locator(".knowledge-ui").first().waitFor({ state: "detached" });
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    await expectWorkspace();
    await wait("添加供应商连接");
    assert.equal(connectionReads(), 2);
    await capture("provider");
    const managed = await status();
    assert.equal(managed.settings.autoStart, false);
    assert.equal(new URL(managed.url).port, String(port));
    const directory = join(root, "docs");
    await mkdir(directory);
    assert.equal(await page.getByRole("button", { name: "内置知识库" }).getAttribute("aria-pressed"), "true");
    await page.getByLabel("连接名称").fill("本地资料");
    await page.getByLabel(/数据目录/).fill(directory);
    await click("保存并连接");
    await wait("创建第一个知识库");
    await capture("first-base");
    await page.getByLabel("知识库名称").fill("产品手册");
    await click("创建并进入");
    await wait("导入第一份文档");
    await page.getByRole("button", { name: "导入文档", exact: true }).first().click();
    const pdf = fileURLToPath(
      new URL("../../../../packages/knowledge/service/test/fixtures/local-knowledge.pdf", import.meta.url),
    );
    await page.getByRole("dialog").locator('input[type="file"]').setInputFiles(pdf);
    await click("开始导入");
    await wait("查看原件");
    assert.ok(requests.includes(managed.url + "/api/knowledge"));
    assert.equal(await page.locator(".knowledge-app").count(), 1);
    assert.equal(await page.locator('iframe[title="知识库管理页面"]').count(), 0);
    await page.locator(".knowledge-reader-toolbar").getByRole("button", { name: "检索知识库" }).waitFor();
    assert.equal(
      await page.locator(".knowledge-document-heading h1").evaluate((h) => getComputedStyle(h).fontSize),
      "28px",
    );
    assert.equal(
      await page.locator(".knowledge-document").evaluate((doc) => getComputedStyle(doc).lineHeight),
      "29.25px",
    );
    assert.equal(await page.locator(".knowledge-rail").count(), 0);
    await click("任务");
    await wait("最近任务");
    await click("关闭任务");
    await click("检索知识库");
    await page.getByLabel("检索问题").fill("海鸥计划归档联系人");
    await click("检索");
    await page.locator(".knowledge-hit").first().waitFor();
    await capture("managed");
    await page.keyboard.press("Escape");
    await page.locator(".knowledge-reader-search").waitFor({ state: "detached" });
    const before = connectionReads();
    await openSettings();
    await settings.getByLabel("本机端口").fill("12345");
    await page.keyboard.press("Escape");
    await settings.waitFor({ state: "detached" });
    await click("检索知识库");
    assert.equal(await page.getByLabel("检索问题").inputValue(), "海鸥计划归档联系人");
    assert.ok(await page.locator(".knowledge-hit").count());
    await page.keyboard.press("Escape");
    assert.equal(connectionReads(), before);
    assert.equal((await status()).settings.port, port);
    await openSettings();
    assert.equal(await settings.getByLabel("本机端口").inputValue(), String(port));
    await settings.getByRole("switch").click();
    await click("保存");
    await settings.waitFor({ state: "detached" });
    assert.equal((await status()).settings.autoStart, true);
    assert.equal((await status()).sessionId, managed.sessionId);
    assert.equal(connectionReads(), before);
    await click("检索知识库");
    assert.equal(await page.getByLabel("检索问题").inputValue(), "海鸥计划归档联系人");
    await page.keyboard.press("Escape");
    await click("查看原件");
    await page.waitForFunction(() => document.querySelector(".knowledge-original-body canvas")?.width > 300);
    await click("下一页");
    await page.getByRole("img", { name: "PDF 第 2 页" }).waitFor();
    await capture("pdf");
    await page.getByRole("dialog").getByRole("button", { name: "关闭", exact: true }).click();
    const assets = await readdir(new URL("../../dist/assets/", import.meta.url));
    for (const name of ["LiberationSans-Regular", "Adobe-GB1-UCS2"]) {
      const path = assets.find((file) => file.startsWith(name + "-"));
      assert.ok(path, "Missing PDF resource " + name);
      const response = await fetch(host.url + "/assets/" + path);
      assert.equal(response.status, 200);
      assert.ok((await response.arrayBuffer()).byteLength > 1024);
    }
    await click("选择知识库");
    await capture("manager");
    await click("添加连接");
    await page.getByRole("combobox", { name: "更多供应商" }).click();
    await page.locator(".knowledge-root").getByRole("option", { name: "只读示例" }).click();
    await page.getByLabel("连接名称").fill("只读资料");
    await click("保存并连接");
    await click("打开团队手册 · 示例");
    await wait("知识库检索");
    await click("选择知识库");
    await page.locator(".knowledge-scope-list").getByText("本地资料").click();
    await click("打开产品手册");
    await wait("查看原件");
    await openSettings();
    await wait("在浏览器打开");
    await capture("settings");
    const web = await browser.newPage();
    web.setDefaultTimeout(8000);
    web.on("pageerror", (e) => errors.push(e.message));
    await web.goto(managed.url);
    await web.getByLabel("访问令牌").fill(webToken);
    await web.getByRole("button", { name: "连接", exact: true }).click();
    await web.getByText("查看原件", { exact: true }).click();
    await web.waitForFunction(() => document.querySelector(".knowledge-original-body canvas")?.width > 300);
    assert.equal(await web.locator(".knowledge-app").count(), 1);
    await web.close();
    const previous = (await status()).sessionId;
    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().endsWith("/api/knowledge/connections") &&
          res.request().postDataJSON()?.action === "info" &&
          res.ok(),
      ),
      click("重启"),
    ]);
    assert.notEqual((await status()).sessionId, previous);
    assert.equal((await status()).url, managed.url);
    await expectWorkspace();
    await wait("查看原件");
    await openSettings();
    await click("停止");
    await wait("本地服务已停止");
    assert.equal(await page.locator(".knowledge-ui").count(), 0);
    await capture("stopped");
    await click("启动服务");
    await expectWorkspace();
    await page
      .locator(".knowledge-picker")
      .getByText(/本地资料/)
      .waitFor();
    await openSettings();
    await page.getByText("已有服务", { exact: true }).click();
    await page.getByLabel("服务地址").fill(url);
    await page.getByLabel("访问令牌").fill("invalid");
    await click("测试连接");
    await wait("服务认证失败，请检查访问令牌。");
    await page.getByLabel("访问令牌").fill(secret);
    await click("测试连接");
    await wait("连接成功");
    assert.equal((await status()).settings.mode, "managed");
    await click("保存并连接");
    await expectWorkspace();
    await page.getByTitle(url).waitFor();
    await page
      .locator(".knowledge-picker")
      .getByText(/远程示例/)
      .waitFor();
    await openSettings();
    assert.equal(await page.getByRole("button", { name: "在浏览器打开" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "停止" }).count(), 0);
    await click("关闭服务设置");
    await settings.waitFor({ state: "detached" });
    assert.ok(requests.includes(url + "/api/knowledge"));
    await wait("知识库检索");
    await capture("headless");
    await page.reload();
    await page
      .locator(".knowledge-picker")
      .getByText(/远程示例/)
      .waitFor();
    assert.ok(!(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).includes(secret));
    const managementUrl = url + "/api/knowledge/connections";
    await page.route(managementUrl, (route) =>
      route.continue({ headers: { ...route.request().headers(), authorization: "Bearer expired" } }),
    );
    await click("选择知识库");
    await wait("服务认证已失效，请检查访问令牌。");
    assert.equal(new URL(page.url()).hash, "#/knowledge-base");
    await page.unroute(managementUrl);
    await click("重试");
    await expectWorkspace();
    await openSettings();
    await click("停用连接");
    await click("确认停用");
    await wait("开始使用知识库");
    await click("输入地址");
    assert.equal(await page.getByLabel("服务地址").inputValue(), "");
    assert.equal(await page.getByLabel("访问令牌").inputValue(), "");
    await page.keyboard.press("Escape");
    await click("启动选项");
    await page.getByRole("switch").click();
    await click("仅保存");
    await wait("本地服务已停止");
    assert.deepEqual((await status()).settings, { mode: "managed", autoStart: true, port: 4318 });
    await openSettings();
    await settings.getByLabel("本机端口").fill(new URL(url).port);
    await click("保存并启动");
    await wait(`端口 ${new URL(url).port} 已被占用，请在服务设置中更换端口。`);
    assert.equal((await status()).running, false);
    await openSettings();
    await settings.getByLabel("本机端口").fill(String(port));
    await click("保存并启动");
    await expectWorkspace();
    await openSettings();
    await click("停止");
    await wait("本地服务已停止");
    assert.equal((await status()).settings.autoStart, true);
    assert.equal((await fetch(url + "/healthz")).status, 200);
    assert.ok(
      requests.every((address) => !address.includes("list_knowledge_service_bases") && !address.includes(secret)),
    );
    assert.deepEqual(errors, []);
    console.log(
      "Browser passed: legacy navigation, direct workspace, service settings, embedded and standalone pages, PDF preview, headless service, authentication recovery, reload and disable.",
    );
  } catch (error) {
    console.log((await page.locator("body").innerText()).slice(0, 800), errors);
    await capture("failure");
    throw error;
  }
} finally {
  await browser?.close();
  await host.close();
  if (standalone.connected) standalone.send("knowledge-close");
  await exited;
  await rm(root, { recursive: true, force: true });
}
