import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  mkdir,
  readdir,
  readFile,
  writeFile,
  stat,
  access,
} from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Optional local dependency. Keep the browser runner outside the application bundle.
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
const root = fileURLToPath(new URL("../../", import.meta.url));
const output = process.env.GAMEPLAY_SCREENSHOTS;
if (output) await mkdir(output, { recursive: true });
const server = spawn(process.execPath, ["test/preview-packed.mjs"], {
  cwd: root,
  env: { ...process.env, GAMEPLAY_PREVIEW_PORT: "0" },
  stdio: ["ignore", "pipe", "inherit"],
});
const address = new Promise((resolve, reject) => {
  let text = "";
  server.stdout.setEncoding("utf8").on("data", (chunk) => {
    text += chunk;
    const info = text.match(
      /Packed gameplay sandbox: (http:\/\/127\.0\.0\.1:\d+\/)\r?\nIsolated project parent: (.+)\r?\n/,
    );
    if (info) resolve({ url: info[1], parent: info[2] });
  });
  server.once("error", reject);
  server.once("exit", (code) =>
    reject(Error("Preview exited before startup: " + code)),
  );
  setTimeout(
    () => reject(Error("Packed preview did not start")),
    20000,
  ).unref();
});
const errors = [];
let browser, page, app, url, parent;
const btn = (name) =>
  app.getByRole("button", { name, exact: typeof name === "string" });
const click = (name) => btn(name).first().click();
const field = (name) => app.getByLabel(name, { exact: true });
const body = () => app.locator("body").innerText();
const visible = (label) =>
  app.getByText(label, { exact: true }).first().waitFor();
const dialog = () => app.locator("dialog[open]");
const confirmSave = async () => {
  await dialog().getByRole("button", { name: "保存项目", exact: true }).click();
  await dialog().waitFor({ state: "detached", timeout: 15000 });
};
async function go(width = 1440, height = 900, theme = "light", touch = false) {
  if (page) await page.close();
  page = await browser.newPage({
    viewport: { width, height },
    locale: "zh-CN",
    hasTouch: touch,
  });
  page.setDefaultTimeout(7000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto(url + "?theme=" + theme);
  app = page.frameLocator("iframe#app");
  await btn("新建项目").waitFor();
}
async function snap(name) {
  if (!output) return;
  await page.mouse.move(0, 0);
  await page.screenshot({
    path: join(output, name + ".png"),
    animations: "disabled",
  });
}
async function fill(label, value) {
  const input = field(label);
  await input.fill(String(value));
  await input.press("Enter");
}
async function finish() {
  await click("关闭项目");
  await app.locator(".gs-library,dialog[open]").first().waitFor();
  if (await dialog().count()) await click("放弃修改");
  await btn("新建项目").waitFor();
}
const scenarios = [];
function scenario(title, fn) {
  scenarios.push({ title, fn });
}

scenario("棋盘参数、原局、复测、保存、重开", async () => {
  await go(1350, 850);
  await snap("library");
  await click("编辑河岸棋盘副本");
  const setFee = async (n) => {
    const input = field("稳走费用");
    await input.fill(String(n));
    await input.press("Enter");
  };
  assert.equal(await field("稳走费用").inputValue(), "3");
  await setFee(7);
  await click("查看稳走费用的引用");
  assert.match(await body(), /引用位置 · 3/);
  await snap("fee-adv");
  await click("试玩");
  await click(/稳走 1 格 · 7 资金/);
  await snap("walk");
  assert.match(await body(), /资金\s*41/);
  await click("文字视图");
  assert.match(await body(), /资金\s*41/);
  await click("切换画面");
  await click("返回编辑");
  await click("撤销");
  assert.equal(await field("稳走费用").inputValue(), "3");
  await click("复测上局");
  await snap("rerun");
  assert.match(await body(), /资金\s*45/);
  await click("返回编辑");
  await setFee(61);
  await click("复测上局");
  assert.match(await body(), /第 1 步停止/);
  assert.match(await body(), /资金\s*60/);
  await click("返回编辑");
  await click("撤销");
  await click("保存项目");
  await field("项目名称").fill("商路一期");
  await click("选择目录");
  await app.locator("dialog").getByRole("button", { name: "保存项目" }).click();
  await app.locator("dialog").waitFor({ state: "detached", timeout: 15000 });
  await click("关闭项目");
  await click(/^商路一期/);
  await field("稳走费用").waitFor();
  await snap("saved");

  assert.equal(await field("稳走费用").inputValue(), "3");
  const directory = join(parent, "商路一期"),
    file = join(directory, "project.json");
  const saved = JSON.parse(await readFile(file, "utf8"));
  assert.deepEqual(Object.keys(saved).sort(), [
    "assets",
    "formatVersion",
    "game",
    "name",
  ]);
  assert.equal(saved.assets.length, 2);
  for (const entry of saved.assets)
    assert.ok((await stat(join(directory, entry.path))).size > 100);
  assert.equal(saved.formatVersion, 1);
  assert.doesNotMatch(
    JSON.stringify(saved),
    /templateId|runId|sessionId|data:image/,
  );
  assert.deepEqual(
    (await readdir(directory)).filter((name) => name.endsWith(".json")),
    ["project.json"],
  );
  await finish();
});

scenario("空白项目、规则库、自定义规则、撤销重做", async () => {
  await go(1320, 830);
  await click("从空白开始");
  await snap("blank");
  await click("地图");
  await click("单位");
  await click("从规则库添加");
  await snap("newAction");
  await click("添加四向自由移动 · 4 条");
  await snap("newActor");
  await click("试玩");
  await click("向右");
  assert.equal(await btn(/第 2 列/).count(), 1);
  await click("返回编辑");
  await click("撤销");
  assert.doesNotMatch(await body(), /场景规则 · 4/);
  await click("重做");
  await click("单位 1");
  await click("自定义规则");
  await snap("cmd");
  const action = field("执行动作 1");
  const owner = field("规则归属");
  const unit = await owner.inputValue();
  await action.selectOption("grid.move");
  await field("步数").fill("3");
  await owner.selectOption({ index: 0 });
  await visible("当前规则无法使用此行为，请更换行为或调整规则归属。");
  assert.equal(
    await action.locator('option[value="grid.move"]:checked:disabled').count(),
    1,
  );
  await owner.selectOption(unit);
  assert.equal(await field("步数").inputValue(), "3");
  assert.equal(
    await action.locator('option[value="grid.move"]:checked:enabled').count(),
    1,
  );
  await action.selectOption("core.report");
  await field("按钮文字").fill("打招呼");
  await field("消息正文").fill("欢迎！");
  await click("添加规则");
  await click("试玩");
  await click("打招呼");
  assert.match(await body(), /欢迎！/);

  await finish();
});

scenario("条件解绑、导入场景、换图、游戏 JSON", async () => {
  await go(1340, 850);
  await click("编辑河岸棋盘副本");
  await click("查看稳走费用的引用");
  await click("仅解除执行条件的参数绑定");
  assert.match(await body(), /引用位置 · 2/);
  await field("稳走费用").fill("7");
  await field("稳走费用").press("Enter");
  await click("简易编辑");
  assert.equal(await field("稳走费用").inputValue(), "7");
  await click("管理场景");
  await click("峡谷塔防");
  await field("起始补给").fill("3");
  await click("预览插入");
  await click("确认修改");
  await snap("insert");
  assert.equal(await field("起始补给").inputValue(), "3");
  await click("撤销");
  await click("项目资源");
  const chooser = page.waitForEvent("filechooser");
  await click("替换资源 riverbank");
  await (await chooser).setFiles(join(root, "assets/valley-map.webp"));
  await app
    .locator(".gs-file-row")
    .filter({ hasText: "riverbank" })
    .getByText(/230 KiB/)
    .waitFor();
  await snap("imgUpdate");
  await click("完成");
  await click("撤销");
  await click("高级编辑");
  await click("游戏文档 JSON");
  const input = field("游戏 JSON");
  const data = JSON.parse(await input.inputValue());
  data.title = "新游戏";
  await input.fill(JSON.stringify(data));
  await click("预览修改");
  await click("确认修改");
  assert.match(await body(), /新游戏/);

  await finish();
});

scenario("试算、账目、规则定位与复测对照", async () => {
  await go(1360, 880);
  await click("编辑河岸棋盘副本");
  await click("操作试算");
  await click(/稳走 1 格/);
  await snap("calc");
  assert.match(await body(), /变化 -15/);
  await click("留作对照并重算");
  await click(/赶路 2 格/);
  await snap("calc2");
  await click("关闭对话框");
  assert.equal(await btn("撤销").isDisabled(), true);
  await click("试玩");
  await click(/稳走 1 格/);
  await click("操作记录");
  await click("定位规则 walk");
  assert.match(await body(), /编辑规则/);
  await click("简易编辑");
  await field("稳走费用").fill("7");
  await field("稳走费用").press("Enter");
  await click("复测上局");
  await click("查看对照");
  await snap("diff");
  assert.match(await body(), /原局 60 → 57/);

  await finish();
});

scenario("深色模式、流程拖拽、改写分支、直达结局", async () => {
  await go(1360, 860, "dark");
  await click("编辑雾灯渡口副本");
  await snap("storySimple");
  await click("高级编辑");
  await snap("flow");
  const grip = btn("段落 雾中的码头");
  const b = await grip.boundingBox();
  await page.mouse.move(b.x + 8, b.y + 8);
  await page.mouse.down();
  await page.mouse.move(b.x + 25, b.y + 57, { steps: 8 });
  await page.mouse.up();
  assert.equal(await btn("撤销").isEnabled(), true);
  await click("试玩");
  await click(/登上渡船/);
  assert.match(await body(), /最后一班船/);
  await click("返回编辑");
  await click("撤销");
  await click("简易编辑");
  await app.getByText("选项去向", { exact: true }).click();
  await field("登上渡船").selectOption("grounded");
  await click("试玩");
  await click(/登上渡船/);
  assert.match(await body(), /搁浅/);

  await finish();
});

scenario("无效输入、中文组合输入、关闭确认与恢复", async () => {
  await go(1240, 790);
  await click("编辑河岸棋盘副本");
  const el = field("稳走费用");
  await el.fill("-");
  await click("高级编辑");
  assert.equal(await el.inputValue(), "-");
  await click("试玩");
  assert.equal(await app.locator(".gs-player").count(), 0);
  await el.press("Escape");
  assert.equal(await el.inputValue(), "3");
  const protectedCopy = page.waitForResponse((res) => {
    if (!res.url().includes("/data?") || res.request().method() !== "POST")
      return false;
    return res.request().postData()?.includes("gameplay-v1/drafts/");
  });
  await el.focus();
  await el.dispatchEvent("compositionstart", { data: "7" });
  await el.fill("7");
  await click("高级编辑");
  assert.equal(await app.locator(".gs-simple").count(), 1);
  await el.dispatchEvent("compositionend", { data: "7" });
  await el.press("Enter");
  await click("高级编辑");
  await click("关闭项目");
  await click("继续编辑");
  await click("简易编辑");
  assert.equal(await field("稳走费用").inputValue(), "7");
  await snap("badInput");

  await protectedCopy;
  await page.reload();
  await click(/恢复为独立草稿/);
  assert.equal(await field("稳走费用").inputValue(), "7");
  await click("保存项目");
  await visible("保存为项目");
  await click("取消");
  await finish();
});

scenario("窄屏触控、防塔建造、退一步、原局与重新运行", async () => {
  await go(390, 844, "light", true);
  await page.locator("#layout").click();
  await btn("试玩峡谷塔防").tap();
  await btn(/建造中线炮塔 · 4 补给/).tap();
  assert.match(await body(), /补给\s*1\b/);
  await snap("tower-touch");
  await btn("开启下一波").tap();
  await btn("推进一轮").first().tap();
  await click("退一步");
  await click("文字视图");
  assert.match(await body(), /补给\s*1\b/);
  await click("返回编辑");
  await field("起始补给").fill("3");
  await field("起始补给").press("Enter");
  await click("继续原局");
  assert.match(await body(), /补给\s*1\b/);
  await click("返回编辑");
  await click("试玩");
  assert.equal(await btn(/建造中线炮塔 · 4 补给/).isDisabled(), true);
  await click("重新运行");
  assert.match(await body(), /补给\s*3\b/);
  await finish();
});

scenario("普通布局、新建、保存、解除登记、从目录重新登记", async () => {
  await go(1260, 820);
  await page.locator("#layout").click();
  await click("新建项目");
  await field("起始内容").selectOption({ label: "峡谷塔防" });
  await field("项目名称").fill("山口试验");
  await field("起始补给").fill("8");
  await click("选择目录");
  await click("创建项目");
  assert.equal(await field("起始补给").inputValue(), "8");
  await fill("起始补给", 6);
  await click("保存项目");
  await visible("已保存");
  await finish();
  const file = join(parent, "山口试验", "project.json");
  const before = await readFile(file, "utf8");
  assert.equal(
    JSON.parse(before).game.scenes[0].parameters.find(
      (p) => p.id === "starting",
    ).value,
    6,
  );
  await click("移出项目库 山口试验");
  await click("确认");
  await btn("移出项目库 山口试验").waitFor({ state: "detached" });
  assert.equal(await readFile(file, "utf8"), before);
  await page.locator("#directory").selectOption("山口试验");
  await click("打开目录");
  await click("选择目录");
  assert.equal(await field("起始补给").inputValue(), "6");
  assert.equal(await readFile(file, "utf8"), before);
  await click("试玩");
  await visible("峡谷塔防");
  await click(/建造中线炮塔 · 4 补给/);
  assert.match(await body(), /补给\s*2\b/);
  await finish();
});

scenario("首存中断重试、外部冲突与另存副本", async () => {
  await go(1240, 810);
  await click("编辑河岸棋盘副本");
  await fill("稳走费用", 9);
  const file = join(parent, "故障演练", "project.json");
  let failures = 0;
  await page.route("**/files", async (route) => {
    const input = route.request().postDataJSON();
    if (
      input.method === "write.begin" &&
      input.params.filePath === file &&
      !failures
    ) {
      failures++;
      return route.fulfill({
        json: {
          ok: false,
          error: { code: "PERMISSION_DENIED", message: "验收写入失败" },
        },
      });
    }
    return route.continue();
  });
  await click("保存项目");
  await field("项目名称").fill("故障演练");
  await click("选择目录");
  await dialog().getByRole("button", { name: "保存项目" }).click();
  await dialog().getByRole("alert").waitFor();
  assert.equal(failures, 1);
  await assert.rejects(access(file), { code: "ENOENT" });
  await confirmSave();
  assert.equal(await field("稳走费用").inputValue(), "9");
  const other = (await readFile(file, "utf8")) + " ";
  await writeFile(file, other);
  await click("试玩");
  await click("返回编辑");
  await fill("稳走费用", 12);
  await click("保存项目");
  await visible("保存未完成");
  await snap("conflict");
  assert.equal(await readFile(file, "utf8"), other);
  await click("另存为新项目");
  await field("项目名称").fill("故障演练副本");
  await click("选择目录");
  await confirmSave();
  assert.equal(await readFile(file, "utf8"), other);
  assert.equal(await btn("撤销").isDisabled(), true);
  assert.equal(await btn("继续原局").count(), 0);
  const saved = JSON.parse(
    await readFile(join(parent, "故障演练副本", "project.json"), "utf8"),
  );
  assert.equal(
    saved.game.scenes[0].parameters.find((p) => p.id === "fee").value,
    12,
  );
  await finish();
});

scenario("非项目目录不读取无关文件，不创建项目", async () => {
  const directory = join(parent, "其他目录");
  await mkdir(directory);
  const file = join(directory, "notes.json");
  await writeFile(file, "this file must stay unchanged");
  await go(1180, 800);
  const attempted = [];
  page.on("request", (r) => {
    if (r.method() !== "POST" || !r.url().endsWith("/files")) return;
    const req = r.postDataJSON();
    if (req.params?.filePath === file) attempted.push(req.method);
  });
  await page.locator("#directory").selectOption("其他目录");
  await click("打开目录");
  await click("选择目录");
  await app
    .getByRole("alert")
    .filter({ hasText: "目录中没有 project.json" })
    .waitFor();
  assert.deepEqual(attempted, []);
  assert.equal(await readFile(file, "utf8"), "this file must stay unchanged");
  await assert.rejects(access(join(directory, "project.json")), {
    code: "ENOENT",
  });
});

scenario("可视化调度、选择排序、逐个处理与暂停单步", async () => {
  await go(1330, 860);
  await click("从空白开始");
  const tree = (name) =>
    app.locator(".gs-explorer").getByRole("button", { name, exact: true });
  const sceneRule = async () => {
    await tree("第一关").click();
    await click("自定义规则");
  };
  const saveRule = async () => {
    await click("添加规则");
    await dialog().waitFor({ state: "detached" });
  };
  await tree("我的游戏").click();
  await field("启用逻辑时钟").check();
  await sceneRule();
  assert.equal(
    await field("执行动作 1").locator('option[value="grid.move"]').count(),
    0,
  );
  await field("按钮文字").fill("开启计时");
  await field("执行动作 1").selectOption("core.schedule");
  await field("触发次数").fill("2");
  await field("重复间隔刻数").fill("3");
  await snap("schedule");
  await saveRule();
  await sceneRule();
  await field("事件").selectOption("core.timer");
  await field("消息正文").fill("钟声响起");
  await saveRule();
  await sceneRule();
  await field("按钮文字").fill("处理场景");
  await click("添加目标选择");
  await click("添加排序");
  await field("排序方向").selectOption("desc");
  await field("执行动作 1").selectOption("core.each");
  await field("逐项动作 1").selectOption("core.report");
  await field("消息正文").fill("已处理场景");
  await snap("sorting");
  await saveRule();
  await click("试玩");
  await click("处理场景");
  await visible("已处理场景");
  await click("开启计时");
  await visible("钟声响起");
  await click("暂停");
  await click("推进一刻");
  await click("退一刻");
  await click("继续游戏");
  await click("操作记录");
  await app.locator(".gs-ledger").getByText("钟声响起").first().waitFor();
  await click("关闭记录");
  await finish();
});

try {
  ({ url, parent } = await address);
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined,
  });
  const matches = scenarios.filter(({ title }) =>
    title.includes(process.env.GAMEPLAY_SCENARIO ?? ""),
  );
  assert.ok(matches.length, "没有匹配的界面用例");
  for (const { title, fn } of matches) {
    try {
      await fn();
      assert.deepEqual(errors, []);
      console.log("✓ " + title);
    } catch (error) {
      console.error(
        "Failed: " + title,
        (await body().catch(() => "")).slice(-1200),
        errors,
      );
      await snap("failure").catch(() => {});
      throw error;
    }
  }
  console.log("Packed UI checks passed");
} finally {
  await browser?.close();
  if (server.exitCode === null && server.signalCode === null) {
    const stopped = once(server, "exit");
    server.kill("SIGINT");
    await stopped;
  }
}
