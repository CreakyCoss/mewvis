import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { fork } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Knowledge } from "@mewvis/knowledge-sdk";
import { startServer } from "../../../server/dist/server.js";

const { chromium } = await import(process.env.MEWVIS_PLAYWRIGHT_MODULE ?? "playwright");
const root = await mkdtemp(join(tmpdir(), "knowledge-browser-"));
const token = randomBytes(32).toString("hex");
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
  ["--port", "0", "--config-dir", join(root, "other"), "--client-origin", host.url],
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
  await seed(url, secret, "Existing");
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
      await page.screenshot({ path: join(process.env.MEWVIS_TEST_SCREENSHOTS, name + ".png") });
  };
  try {
    await page.goto(host.url + "/#/knowledge");
    const nav = page.getByRole("navigation", { name: "主导航" });
    await nav.getByTitle("知识库", { exact: true }).waitFor();
    const titles = await nav.locator("a").evaluateAll((links) => links.map((link) => link.title));
    assert.equal(titles[titles.indexOf("知识库") + 1], "新知识库");
    await nav.getByTitle("新知识库").click();
    await wait("未配置");
    await capture("new");
    await page.getByText("本地托管", { exact: true }).click();
    await click("保存并启动");
    await wait("还没有知识库");
    const managed = await status();
    assert.equal(managed.settings.autoStart, false);
    await seed(managed.url, process.env.KNOWLEDGE_API_TOKEN, "Managed");
    await click("刷新知识库");
    await wait("Managed · mock");
    assert.ok(requests.includes(managed.url + "/api/knowledge"));
    await capture("managed");
    await click("管理知识库");
    await page.frameLocator('iframe[title="知识库管理页面"]').locator(".knowledge-ui").first().waitFor();
    await page.getByRole("dialog").getByRole("button", { name: "关闭", exact: true }).click();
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
    await wait("Managed · mock");
    await click("停止");
    await wait("未启动");
    await click("启动");
    await wait("Managed · mock");
    await click("连接设置");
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
    await wait("Existing · mock");
    assert.ok(requests.includes(url + "/api/knowledge"));
    assert.equal(await page.getByRole("button", { name: "管理知识库" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "停止" }).count(), 0);
    await page.reload();
    await wait("Existing · mock");
    assert.ok(!(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).includes(secret));
    await click("连接设置");
    await click("停用连接");
    await click("确认停用");
    await wait("未配置");
    assert.equal(await page.getByLabel("服务地址").inputValue(), "");
    assert.equal(await page.getByLabel("访问令牌").inputValue(), "");
    await page.getByText("本地托管", { exact: true }).click();
    await page.getByRole("switch").click();
    await click("仅保存");
    await wait("未启动");
    assert.deepEqual((await status()).settings, { mode: "managed", autoStart: true, port: 0 });
    await click("启动");
    await wait("Managed · mock");
    await click("停止");
    await wait("未启动");
    assert.equal((await status()).settings.autoStart, true);
    assert.equal((await fetch(url)).status, 200);
    assert.ok(
      requests.every((address) => !address.includes("list_knowledge_service_bases") && !address.includes(secret)),
    );
    assert.deepEqual(errors, []);
    console.log(
      "Browser passed: legacy navigation, managed lifecycle, SDK catalog, embedded UI, external credentials, reload and disable.",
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
