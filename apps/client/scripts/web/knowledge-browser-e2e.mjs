import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { fork } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { importText, waitJob } from "../../../../packages/knowledge/service/test/helpers.mjs";
import { Knowledge } from "@mewvis/knowledge-sdk";
import { createExcerptSelector } from "@mewvis/knowledge-app/excerpts";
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
const search = createServer((_req, res) => {
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ hits: [] }));
});
search.listen(0, "127.0.0.1");
await once(search, "listening");
const searchEndpoint = "http://127.0.0.1:" + search.address().port + "/query";
async function seed(endpoint, token, name) {
  const client = await Knowledge.connect({ endpoint, token });
  try {
    await client.connections.create({
      provider: "http-search",
      name,
      config: { endpoint: searchEndpoint, serviceId: "external", baseId: "policies", baseName: "合同规范" },
    });
  } finally {
    await client.close();
  }
}
let browser;
try {
  const [{ url }] = await once(standalone, "message", { signal: AbortSignal.timeout(8000) });
  await seed(url, secret, "法务中心");
  browser = await chromium.launch({ headless: true, executablePath: process.env.MEWVIS_VIEW_TEST_CHROMIUM_EXECUTABLE });
  const page = await browser.newPage({ viewport: { width: 1152, height: 780 } });
  page.setDefaultTimeout(8000);
  const requests = [];
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let directoryReads = 0;
  page.on("request", (req) => {
    requests.push(req.url());
    if (req.url().endsWith("/api/knowledge/connections") && req.postDataJSON()?.action === "list") directoryReads++;
  });
  const click = (name) => page.getByRole("button", { name, exact: true }).click();
  const wait = (text) => page.getByText(text, { exact: true }).first().waitFor({ state: "visible" });
  const capture = async (name) => {
    if (process.env.MEWVIS_TEST_SCREENSHOTS)
      await page.screenshot({ animations: "disabled", path: join(process.env.MEWVIS_TEST_SCREENSHOTS, name + ".png") });
  };
  try {
    const workspacePath = join(root, "chat-root");
    await mkdir(workspacePath);
    const workspace = await command("create_workspace", {
      input: { path: workspacePath, name: "知识库测试", description: "", groupId: "" },
    });
    assert.ok(workspace.id);
    await page.goto(host.url + "/#/agents");
    const nav = page.getByRole("navigation", { name: "主导航" });
    const openPage = () => nav.getByTitle("知识库", { exact: true }).click();
    const connectionReads = () =>
      requests.filter((address) => address.endsWith("/get_knowledge_service_connection")).length;
    const expectWorkspace = async () => {
      await page.getByText(/^(本地|已有)服务已连接$/).waitFor();
      await page.getByRole("button", { name: "服务设置", exact: true }).waitFor();
      await page.locator(".knowledge-ui").first().waitFor();
      assert.equal(new URL(page.url()).hash, "#/knowledge");
      assert.equal(await page.getByRole("button", { name: "打开知识库", exact: true }).count(), 0);
    };
    const settings = page.getByRole("dialog", { name: "服务设置" });
    const openSettings = async () => {
      await click("服务设置");
      await settings.waitFor();
      assert.equal(new URL(page.url()).hash, "#/knowledge");
    };
    await nav.getByTitle("知识库", { exact: true }).waitFor();
    const titles = await nav.locator("a").evaluateAll((links) => links.map((link) => link.title));
    assert.equal(titles.filter((title) => title.includes("知识库")).length, 1);
    assert.ok(!requests.some((address) => address.endsWith("/get_knowledge_service_status")));
    await openPage();
    const welcome = page.locator(".knowledge-service .knowledge-welcome");
    const expectWelcome = async (title) => {
      await welcome.getByRole("heading", { name: title, exact: true }).waitFor();
      await welcome.locator(".cover .paperMark").waitFor();
    };
    await expectWelcome("开始使用知识库");
    await capture("new");
    await click("体验示例知识库");
    const sample = page.getByRole("dialog", { name: "示例知识库" });
    const sampleDocs = sample.locator(".sample-results button");
    const sampleArticle = sample.getByRole("article");
    assert.equal(await sampleDocs.count(), 12);
    await click("灰度发布要观察多久？");
    assert.equal(await sampleDocs.count(), 3);
    await sample.getByRole("article", { name: "发布流程" }).waitFor();
    assert.match(await sampleArticle.textContent(), /观察 30 分钟/);
    await click("KB-403");
    assert.deepEqual(await sampleArticle.locator("mark").allTextContents(), ["KB-403"]);
    await click("今天天气怎么样？");
    await sample.getByText("没有找到匹配的示例文档").waitFor();
    assert.equal(await sampleArticle.count(), 0);
    await click("查看全部文档");
    assert.equal(await sampleDocs.count(), 12);
    await page.getByLabel("搜索示例文档").fill("交付");
    await click("设计规范");
    await sample.getByRole("article", { name: "设计规范" }).waitFor();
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
    await page.locator(".knowledge-service").waitFor({ state: "detached" });
    await page.goForward();
    await expectWorkspace();
    await wait("添加供应商连接");
    await nav.getByTitle("智能体", { exact: true }).click();
    await page.locator(".knowledge-service").waitFor({ state: "detached" });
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
    const empty = await Knowledge.connect({ endpoint: managed.url, token: webToken });
    assert.deepEqual(await empty.connections.list(), []);
    assert.deepEqual((await empty.bases.list()).items, []);
    assert.ok((await empty.providers.list()).every((p) => p.id !== "mock"));
    await empty.close();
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
    await page.locator(".knowledge-hit button").first().click();
    await page.locator(".knowledge-reader-search").waitFor({ state: "detached" });
    const marks = page.locator(".knowledge-document mark");
    await marks.first().waitFor();
    assert.deepEqual(await marks.allTextContents(), ["海鸥计划的资料归档联系人是林老师。"]);
    await capture("reader-located");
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
    const pdfBody = page.locator(".knowledge-original-body");
    const pdfWidth = await pdfBody.locator("canvas").evaluate((el) => el.clientWidth);
    await click("放大");
    await page.waitForFunction(
      (w) => document.querySelector(".knowledge-original-body canvas").clientWidth > w,
      pdfWidth,
    );
    await click("重置缩放");
    await page.waitForFunction(
      (w) => document.querySelector(".knowledge-original-body canvas").clientWidth === w,
      pdfWidth,
    );
    await pdfBody.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await click("下一页");
    await page.getByRole("img", { name: "PDF 第 2 页" }).waitFor();
    await page.waitForFunction(() => document.querySelector(".knowledge-original-body").scrollTop === 0);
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
    assert.equal(await page.getByText("只读示例").count(), 0);
    await click("HTTP 检索");
    await page.getByLabel("连接名称").fill("行政服务");
    await page.getByLabel("检索地址").fill(searchEndpoint);
    await page.getByLabel("服务 ID").fill("admin");
    await page.getByLabel("知识库 ID").fill("handbook");
    await page.getByLabel("知识库名称").fill("员工手册");
    await click("保存并连接");
    await click("打开员工手册");
    await wait("知识库检索");
    await click("选择知识库");
    await page.locator(".knowledge-scope-list").getByText("本地资料").click();
    await click("打开产品手册");
    await wait("查看原件");
    const serviceBar = page.locator('footer[aria-label="知识库服务"]');
    await capture("connected");
    const beforeSample = directoryReads;
    await serviceBar.getByRole("button", { name: "体验示例知识库" }).click();
    assert.equal(await page.getByLabel("搜索示例文档").inputValue(), "");
    await click("差旅报销需要哪些凭证？");
    await sample.getByRole("article", { name: "差旅报销指南" }).waitFor();
    assert.match(await sampleArticle.textContent(), /交通发票、住宿发票和酒店费用明细/);
    await capture("sample");
    await click("清空检索");
    assert.equal(await sampleDocs.count(), 12);
    await page.keyboard.press("Escape");
    await wait("查看原件");
    assert.equal(directoryReads, beforeSample);
    await nav.getByTitle("智能体", { exact: true }).click();
    const beforeEditor = directoryReads;
    await Promise.all([
      page.waitForRequest(
        (req) => req.url().endsWith("/api/knowledge/connections") && req.postDataJSON()?.action === "list",
      ),
      click("新建智能体"),
    ]);
    assert.equal(directoryReads, beforeEditor + 1);
    const agentTab = (name) => page.getByRole("tab", { name, exact: true }).click();
    await agentTab("知识库");
    await click("保存智能体");
    await wait("请填写名称");
    await page.waitForFunction(() => document.activeElement?.id === "agent-name");
    await page.locator("#agent-name").fill("手册助手");
    await page.locator("#agent-summary").fill("查询团队文档，核对产品信息和归档流程。");
    const instructions = page.locator("#agent-instructions");
    const fitsInstructions = () => instructions.evaluate((el) => el.scrollHeight <= el.clientHeight + 1);
    await instructions.fill("先查阅产品手册和交付规范，核对引用来源并列出需要确认的信息。\n".repeat(24));
    assert.ok(await fitsInstructions(), "long instructions fit without expanding the editor");
    await click("展开编辑");
    assert.ok(await fitsInstructions(), "expanded instructions also use the panel scrollbar");
    await instructions.fill("先查阅手册，再回答问题。\n注明引用来源，列出需要核实的信息。");
    await page.keyboard.press("Escape");
    assert.ok((await instructions.evaluate((el) => el.offsetHeight)) <= 91, "short instructions shrink back");
    await click("添加适用场景");
    const line = (name) => page.getByRole("textbox", { name, exact: true });
    await line("适用场景1").fill("产品咨询");
    await line("适用场景1").press("Enter");
    await line("适用场景2").fill("项目归档");
    await click("添加适用场景");
    await click("移除适用场景3");
    await click("添加示例任务");
    await line("示例任务1").evaluate((element) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", "海鸥计划如何归档？\n帮我核对交付清单。");
      element.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
    });
    await line("示例任务2").waitFor();
    await agentTab("技能与工具");
    const skills = page.getByRole("region", { name: "技能", exact: true });
    const skillRows = skills.getByRole("checkbox");
    await skills.getByRole("button", { name: "全选", exact: true }).click();
    assert.equal(await skills.getByRole("checkbox", { checked: true }).count(), await skillRows.count());
    await skillRows.first().click();
    const tools = page.getByRole("region", { name: "工具" });
    await tools.getByRole("status").filter({ hasText: "正在加载" }).waitFor({ state: "hidden" });
    if (await tools.getByRole("checkbox").count()) {
      await tools.getByRole("checkbox").first().click();
      await tools.getByRole("checkbox").nth(1).click();
      await capture("agent-tools");
      await click("改用聊天工具");
      await wait("沿用聊天");
    } else {
      await tools.getByRole("button", { name: "重试" }).waitFor();
    }
    const skillCount = await skills.getByRole("checkbox", { checked: true }).count();
    await agentTab("知识库");
    const bindingList = page.getByRole("region", { name: "智能体知识库" });
    const manual = bindingList.getByRole("checkbox", { name: /产品手册.*本地资料/ });
    const team = bindingList.getByRole("checkbox", { name: /员工手册.*行政服务/ });
    await manual.waitFor();
    const agentReads = directoryReads;
    assert.equal(agentReads, beforeEditor + 1, "opening the editor loads the directory once across tabs");
    await agentTab("基本信息");
    await agentTab("知识库");
    await manual.waitFor();
    assert.equal(directoryReads, agentReads);
    await click("全选 2 个库");
    assert.ok((await manual.isChecked()) && (await team.isChecked()));
    assert.equal(await page.getByRole("dialog").count(), 1);
    const search = bindingList.getByLabel("搜索知识库");
    await search.fill("HTTP 检索");
    await click("取消全选结果");
    await wait("另外 1 个已选库保持不变");
    await search.press("Escape");
    assert.ok((await manual.isChecked()) && !(await team.isChecked()));
    await agentTab("基本信息");
    assert.equal(await page.locator("#agent-name").inputValue(), "手册助手");
    assert.equal((await command("get_agent_settings")).agents.length, 0);
    await click("保存智能体");
    await wait("手册助手");
    const agent = (await command("get_agent_settings")).agents[0];
    assert.deepEqual(agent.useCases, ["产品咨询", "项目归档"]);
    assert.deepEqual(agent.starterPrompts, ["海鸥计划如何归档？", "帮我核对交付清单。"]);
    assert.deepEqual(agent.toolNames, []);
    assert.equal(agent.skillKeys.length, skillCount);
    const binding = agent.knowledgeCollectionIds;
    assert.equal(binding.length, 1);
    assert.match(binding[0], /^kb1:[a-f0-9]{64}$/);
    // Replay an assistant answer against a real PDF revision, without requiring a model provider.
    const sdk = await Knowledge.connect({ endpoint: managed.url, token: webToken });
    try {
      const profile = (await sdk.connections.list()).find((entry) => entry.name === "本地资料");
      const kb = await sdk.open(profile.id);
      const {
        items: [base],
      } = await kb.bases.list();
      const {
        hits: [hit],
      } = await kb.search({ knowledgeBaseIds: [base.id], query: "海鸥计划归档联系人" });
      const excerpt = createExcerptSelector("海鸥计划归档联系人")(hit);
      assert.ok(excerpt.focus);
      const citation = {
        target: binding[0],
        library: "本地资料 / 产品手册",
        title: hit.title,
        text: excerpt.text,
        document: { id: hit.documentId, revision: hit.documentRevision, ...excerpt.characters, focus: excerpt.focus },
      };
      const deliverables = await kb.bases.create({ name: "交付规范" });
      const imported = await waitJob(
        kb,
        await kb.documents.import({
          knowledgeBaseId: deliverables.id,
          documents: ["发布流程.md", "版本验收清单.md", "故障回滚指南.md"].map((title) => ({
            title,
            text: title + "\n交付计划按流程执行。",
          })),
        }),
      );
      assert.equal(imported.state, "succeeded");
      await kb.close();
      const removedId = "kb1:" + "a".repeat(64);
      const chat = await command("save_chat", {
        input: {
          workspacePath,
          workspaceId: workspace.id,
          chatId: "knowledge-test",
          origin: { kind: "builtin", sceneId: "chat" },
          title: "归档说明",
          options: { selectedAgentId: agent.id, selectedKnowledgeCollectionIds: [removedId] },
          messages: [
            {
              id: "q",
              role: "user",
              status: "done",
              createdAt: 1,
              blocks: [{ type: "text", id: "q1", content: "海鸥计划如何归档？" }],
            },
            {
              id: "a",
              role: "assistant",
              status: "done",
              createdAt: 2,
              knowledge: { citations: [citation] },
              blocks: [{ type: "text", id: "a1", content: "请查阅手册中的归档说明 [R1]。" }],
            },
          ],
        },
      });
      assert.ok(chat.id);
      const beforeChat = directoryReads;
      await page.goto(host.url + "/#/chats/" + workspace.id + "/" + chat.id);
      await click("稍后");
      await click("[R1]");
      await capture("citation");
      await click("定位到原文");
      const original = page.getByRole("dialog").locator(".knowledge-document");
      await original.locator("mark").first().waitFor();
      assert.deepEqual(await original.locator("mark").allTextContents(), ["海鸥计划的资料归档联系人是林老师。"]);
      assert.match(await original.textContent(), /验收报告和最终交付清单/);
      await capture("original");
      await page.keyboard.press("Escape");
      const knowledgeMenu = page.getByRole("region", { name: "会话知识库" });
      const filter = knowledgeMenu.getByRole("textbox", { name: "搜索知识库" });
      const libraries = knowledgeMenu.getByRole("menuitemcheckbox");
      const product = knowledgeMenu.getByRole("menuitemcheckbox", { name: /产品手册.*本地资料.*内置知识库/ });
      const deliver = knowledgeMenu.getByRole("menuitemcheckbox", { name: /交付规范.*本地资料.*内置知识库/ });
      const extra = knowledgeMenu.getByRole("menuitemcheckbox", { name: /员工手册.*行政服务.*HTTP 检索/ });
      const openKnowledge = async () => {
        await page.getByRole("button", { name: /手册助手.*选择模型/ }).click();
        await page.getByRole("menuitem", { name: /知识库/ }).click();
        await product.waitFor();
        assert.equal(await filter.inputValue(), "");
      };
      const closeKnowledge = async () => {
        await page.keyboard.press("Escape");
        await page.getByRole("menu").first().waitFor({ state: "hidden" });
      };
      await openKnowledge();
      await knowledgeMenu.getByText("已选 0 个").waitFor();
      assert.equal(await knowledgeMenu.getByText(/来自智能体|只读示例|暂不可用的知识库/).count(), 0);
      assert.equal(await libraries.count(), 3);
      assert.equal(await product.isChecked(), false);
      assert.ok(await product.isEnabled());
      await extra.click();
      assert.ok((await extra.isChecked()) && !(await product.isChecked()));
      assert.equal(await page.getByRole("dialog").count(), 0);
      await closeKnowledge();
      const pageReads = directoryReads;
      assert.equal(pageReads, beforeChat + 1, "chat reads one directory including citation preview");
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await openKnowledge();
      assert.equal(await knowledgeMenu.getByText("正在加载知识库…").count(), 0);
      assert.ok(await extra.isChecked());
      await extra.click();
      await closeKnowledge();
      assert.equal(directoryReads, pageReads, "focus and reopening the picker do not read the directory");

      // A connection created in a separate process becomes available on explicit refresh.
      const docsDirectory = join(root, "engineering");
      await mkdir(docsDirectory);
      const engineering = await sdk.connections.create({
        name: "研发中心",
        provider: "builtin",
        config: { directory: docsDirectory },
      });
      const added = await sdk.open(engineering.id);
      const api = await added.bases.create({ name: "接口文档" });
      await importText(added, api, [{ title: "接口约定.md", text: "所有接口使用统一的错误码。" }]);
      await added.close();
      await openKnowledge();
      await knowledgeMenu.getByRole("button", { name: "刷新知识库" }).click();
      await knowledgeMenu.getByRole("button", { name: "全选 4 个库" }).waitFor();
      assert.equal(directoryReads, pageReads + 1, "manual refresh reads the directory once");
      assert.equal(await libraries.count(), 4);
      assert.equal(await knowledgeMenu.getByRole("menuitem").count(), 0);
      assert.equal(await knowledgeMenu.getByText(/发布流程.md/).count(), 0);
      const branch = knowledgeMenu.getByRole("menuitemcheckbox", { name: /接口文档.*研发中心.*内置知识库/ });
      const beforeSearch = directoryReads;
      await deliver.click();
      await capture("chat-libraries");
      await filter.fill("  手册 ");
      assert.equal(await libraries.count(), 2);
      await click("全选 2 个结果");
      assert.ok((await product.isChecked()) && (await extra.isChecked()));
      await knowledgeMenu.getByText("已选 3 个").waitFor();
      await knowledgeMenu.getByText("另有 1 个已选库未显示").waitFor();
      await capture("chat-libraries-search");
      await click("取消全选结果");
      await filter.fill("本地资料");
      assert.equal(await libraries.count(), 2);
      assert.ok(await deliver.isChecked());
      assert.equal(await product.isChecked(), false);
      await filter.fill("");
      await product.hover();
      assert.ok(await filter.evaluate((el) => el === document.activeElement), "hovering a result keeps search focus");
      await filter.pressSequentially("http");
      assert.equal(await libraries.count(), 1);
      assert.ok(await extra.isVisible());
      await filter.press("ArrowDown");
      assert.ok(await extra.evaluate((el) => el === document.activeElement));
      await page.keyboard.press("ArrowUp");
      assert.ok(await filter.evaluate((el) => el === document.activeElement));
      await filter.fill("无匹配项");
      await knowledgeMenu.getByText("没有找到知识库").waitFor();
      assert.equal(await knowledgeMenu.getByRole("button", { name: /全选/ }).count(), 0);
      await filter.press("Escape");
      assert.equal(await filter.inputValue(), "");
      assert.equal(await libraries.count(), 4);
      assert.equal(await branch.isChecked(), false);
      assert.equal(directoryReads, beforeSearch, "search and selection use the loaded catalog");
      const readConfig = async () =>
        (await command("load_chat", { input: { workspacePath, chatId: chat.id } })).options;
      const beforeReload = await readConfig();
      assert.equal(beforeReload.selectedKnowledgeCollectionIds.length, 1);
      assert.ok(!beforeReload.selectedKnowledgeCollectionIds.includes(removedId));
      assert.ok(!beforeReload.selectedKnowledgeCollectionIds.includes(binding[0]));
      await page.reload();
      await click("稍后");
      await openKnowledge();
      await deliver.waitFor();
      assert.ok(await deliver.isChecked());
      assert.equal(await product.isChecked(), false);
      await filter.fill("   ");
      await knowledgeMenu.getByRole("button", { name: "全选 4 个库" }).click();
      assert.equal(await knowledgeMenu.getByRole("menuitemcheckbox", { checked: true }).count(), 4);
      await knowledgeMenu.getByText("已选 4 个").waitFor();
      await knowledgeMenu.getByRole("button", { name: "清空搜索" }).click();
      await knowledgeMenu.getByRole("button", { name: "取消全选" }).click();
      assert.equal(await knowledgeMenu.getByRole("menuitemcheckbox", { checked: true }).count(), 0);
      await closeKnowledge();

      await page.setViewportSize({ width: 375, height: 745 });
      await openKnowledge();
      const panel = await knowledgeMenu.boundingBox();
      assert.ok(panel && panel.x >= 0 && panel.x + panel.width <= 375);
      await filter.fill("交付");
      await deliver.click();
      await knowledgeMenu.getByRole("button", { name: "清空搜索" }).click();
      assert.ok(await deliver.isChecked());
      assert.equal(await libraries.count(), 4);
      await capture("chat-libraries-mobile");
      await click("返回对话设置");
      await page.getByRole("menuitem", { name: /知识库/ }).waitFor();
      await closeKnowledge();
      await page.setViewportSize({ width: 1152, height: 780 });
      await nav.getByTitle("智能体", { exact: true }).click();
      await click("编辑智能体 手册助手");
      await line("示例任务1").waitFor();
      await capture("agent-basic");
      await agentTab("知识库");
      await click("全选 4 个库");
      await search.fill("研发中心");
      await click("取消全选结果");
      await search.fill("");
      assert.equal(await bindingList.getByRole("checkbox", { checked: true }).count(), 3);
      await team.click();
      assert.equal(await team.isChecked(), false);
      await team.click();
      await capture("agent-knowledge");
      await click("取消");
      assert.deepEqual((await command("get_agent_settings")).agents[0].knowledgeCollectionIds, binding);
      // Change the catalog through the same host while the conversation is still open.
      await openPage();
      await expectWorkspace();
      await click("选择知识库");
      await page.locator(".knowledge-scope-list").getByText("本地资料").click();
      await click("交付规范的更多操作");
      await page.getByRole("menuitem", { name: "编辑信息" }).click();
      await page.getByLabel("知识库名称").fill("交付指南");
      await click("保存修改");
      await page.getByRole("button", { name: "打开交付指南" }).waitFor();
      await page.keyboard.press("Escape");
      const beforeReturn = directoryReads;
      await page.goto(host.url + "/#/chats/" + workspace.id + "/" + chat.id);
      await click("稍后");
      await openKnowledge();
      const renamed = knowledgeMenu.getByRole("menuitemcheckbox", { name: /交付指南/ });
      await renamed.waitFor();
      assert.equal(directoryReads, beforeReturn + 1, "returning to an open chat reads one new directory");
      assert.ok(await renamed.isChecked(), "a renamed library keeps its selection in an open conversation");
      assert.equal(await deliver.count(), 0);
      await closeKnowledge();
      await nav.getByTitle("智能体", { exact: true }).click();
      await click("编辑智能体 手册助手");
      await agentTab("知识库");
      await bindingList.getByRole("checkbox", { name: /交付指南/ }).waitFor();
      await click("取消");
      await sdk.connections.remove(engineering.id);
    } finally {
      await sdk.close();
    }
    // Template reset must stay in the editor until the user chooses Save.
    const [template] = (await command("get_agent_templates")).templates;
    await command("add_agent_from_template", { templateId: template.id });
    await page.reload();
    await click("编辑智能体 " + template.name);
    await page.locator("#agent-name").fill("已修改的智能体");
    await click("保存智能体");
    await click("编辑智能体 已修改的智能体");
    await click("更多操作");
    await page.getByRole("menuitem", { name: "重置为模板" }).click();
    await click("重置");
    await wait("已恢复模板，保存后生效");
    assert.equal(await page.locator("#agent-name").inputValue(), template.name);
    await click("取消");
    assert.ok((await command("get_agent_settings")).agents.some((item) => item.name === "已修改的智能体"));
    await openPage();
    await expectWorkspace();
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
    // The standalone browser has its own last-opened library.
    await web.getByRole("button", { name: "选择知识库" }).click();
    await web.locator(".knowledge-scope-list").getByText("本地资料").click();
    await web.getByRole("button", { name: "打开产品手册" }).click();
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
    await expectWelcome("本地服务已停止");
    assert.equal(await page.locator(".knowledge-ui").count(), 0);
    await welcome.getByText("本机端口 " + port, { exact: true }).waitFor();
    await capture("stopped");
    await click("输入地址");
    await page.getByLabel("服务地址").fill(url);
    await page.keyboard.press("Escape");
    await page.reload();
    await expectWelcome("本地服务已停止");
    assert.deepEqual((await status()).settings, { mode: "managed", port, autoStart: true });
    assert.equal((await status()).running, false);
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
      .getByText(/法务中心/)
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
      .getByText(/法务中心/)
      .waitFor();
    assert.ok(!(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).includes(secret));
    const managementUrl = url + "/api/knowledge/connections";
    await page.route(managementUrl, (route) =>
      route.continue({ headers: { ...route.request().headers(), authorization: "Bearer expired" } }),
    );
    await click("选择知识库");
    await expectWelcome("知识库连接异常");
    await wait("服务认证已失效，请检查访问令牌。");
    await capture("connection-error");
    assert.equal(new URL(page.url()).hash, "#/knowledge");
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
    await expectWelcome("本地服务已停止");
    assert.deepEqual((await status()).settings, { mode: "managed", autoStart: true, port: 4318 });
    await page.setViewportSize({ width: 928, height: 510 });
    await capture("stopped-short");
    assert.ok(
      await welcome.evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
      "service actions fit a short window",
    );
    await page.setViewportSize({ width: 1152, height: 780 });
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
    await expectWelcome("本地服务已停止");
    assert.equal((await status()).settings.autoStart, true);
    assert.equal((await fetch(url + "/healthz")).status, 200);
    assert.ok(requests.every((address) => !address.includes(secret)));
    assert.deepEqual(errors, []);
    console.log(
      "Browser passed: unified knowledge navigation, agent and chat selection, saved citations and originals, direct workspace, service settings, embedded and standalone pages, PDF preview, headless service, authentication recovery, reload and disable.",
    );
  } catch (error) {
    console.log((await page.locator("body").innerText()).slice(0, 800), errors);
    await capture("failure");
    throw error;
  }
} finally {
  search.close();
  await browser?.close();
  await host.close();
  if (standalone.connected) standalone.send("knowledge-close");
  await exited;
  await rm(root, { recursive: true, force: true });
}
