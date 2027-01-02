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
  await btn("新建游戏").waitFor();
}
async function snap(name) {
  if (!output) return;
  await page.mouse.move(0, 0);
  await app.locator(".gs-app > main").screenshot({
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
  await btn("新建游戏").waitFor();
}
const scenarios = [];
function scenario(title, fn) {
  scenarios.push({ title, fn });
}

scenario("棋盘参数、原局、复测、保存、重开", async () => {
  await go(1350, 850);
  await snap("library");
  await click("展示河岸棋盘");
  await click("用它创作");
  await click("行动");
  const setFee = async (n) => {
    const input = field("稳走费用");
    await input.fill(String(n));
    await input.press("Enter");
  };
  assert.equal(await field("稳走费用").inputValue(), "3");
  const openingReport = await app.locator(".gs-probe").innerText();
  assert.match(openingReport, /资金 60 → 45 · 装入果箱/);
  assert.match(openingReport, /资金 60 → 45 · 集市摊位/);
  await snap("simple");
  await setFee(7);
  await click("查看稳走费用的引用");
  assert.match(await body(), /引用位置 · 3/);
  await snap("fee-adv");
  await click("独立试玩");
  await click(/稳走 1 格 · 7 资金/);
  await snap("walk");
  assert.match(await body(), /资金\s*41/);
  await click("文字视图");
  assert.match(await body(), /资金\s*41/);
  await click("切换画面");
  await click("返回工作台");
  await click("撤销");
  assert.equal(await field("稳走费用").inputValue(), "3");
  await click("复测上局");
  await snap("rerun");
  assert.match(await body(), /资金\s*45/);
  await click("返回工作台");
  await setFee(61);
  await click("复测上局");
  assert.match(await body(), /第 1 步停止/);
  assert.match(await body(), /资金\s*60/);
  await click("返回工作台");
  await click("撤销");
  await click("保存项目");
  await field("项目名称").fill("商路一期");
  await click("选择目录");
  await app.locator("dialog").getByRole("button", { name: "保存项目" }).click();
  await app.locator("dialog").waitFor({ state: "detached", timeout: 15000 });
  await click("关闭项目");
  await click("打开商路一期");
  await click("行动");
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
  await click("新建游戏");
  await click(/从空白开始/);
  await snap("blank");
  await click("地图");
  await click("单位");
  await click("规则库");
  await snap("newAction");
  await click("添加四向自由移动 · 4 条");
  await snap("newActor");
  await click("独立试玩");
  await click("向右");
  assert.equal(await btn(/第 2 列/).count(), 1);
  await click("返回工作台");
  await click("撤销");
  assert.doesNotMatch(await body(), /场景规则 · 4/);
  await click("重做");
  await click("单位 1");
  await click("规则");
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
  await click("独立试玩");
  await click("确认重开");
  await click("打招呼");
  assert.match(await body(), /欢迎！/);

  await finish();
});

scenario("条件解绑、导入场景、换图、游戏 JSON", async () => {
  await go(1340, 850);
  await click("展示河岸棋盘");
  await click("用它创作");
  await click("行动");
  await click("查看稳走费用的引用");
  await click("仅解除执行条件的参数绑定");
  assert.match(await body(), /引用位置 · 2/);
  await field("稳走费用").fill("7");
  await field("稳走费用").press("Enter");
  await click("简单编辑");
  assert.equal(await field("稳走费用").inputValue(), "7");
  await click("管理场景");
  await click("峡谷塔防");
  await field("玩法版本").selectOption({ label: "补给紧缺" });
  assert.equal(await field("起始补给").inputValue(), "3");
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
  await click("展示河岸棋盘");
  await click("用它创作");
  await click("行动");
  await click("操作试算");
  await dialog()
    .getByRole("button", { name: /稳走 1 格/ })
    .click();
  await snap("calc");
  assert.match(await body(), /变化 -15/);
  await click("留作对照并重算");
  await dialog()
    .getByRole("button", { name: /赶路 2 格/ })
    .click();
  await snap("calc2");
  await click("关闭对话框");
  assert.equal(await btn("撤销").isDisabled(), true);
  await click("独立试玩");
  await click(/稳走 1 格/);
  await click("操作记录");
  await click("定位规则 walk");
  assert.match(await body(), /编辑规则/);
  await click("简单编辑");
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
  await click("展示雾灯渡口");
  await click("用它创作");
  await snap("storySimple");
  await click("高级编辑");
  async function fitChapters() {
    await click("适应画布");
    const clipped = await app.locator(".gs-scene-canvas").evaluate((canvas) => {
      const bounds = canvas.getBoundingClientRect();
      return [...canvas.querySelectorAll(".gs-chapter")]
        .filter((node) => {
          const rect = node.getBoundingClientRect();
          return (
            rect.top < bounds.top ||
            rect.bottom > bounds.bottom ||
            rect.left < bounds.left ||
            rect.right > bounds.right
          );
        })
        .map((node) => node.querySelector(".gs-grip").innerText);
    });
    assert.deepEqual(clipped, [], "适应画布后所有段落都应可见");
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await fitChapters();
  await page.setViewportSize({ width: 1360, height: 860 });
  await fitChapters();
  await snap("flow");
  const grip = btn("段落 雾中的码头");
  const b = await grip.boundingBox();
  await page.mouse.move(b.x + 8, b.y + 8);
  await page.mouse.down();
  await page.mouse.move(b.x + 25, b.y + 57, { steps: 8 });
  await page.mouse.up();
  assert.equal(await btn("撤销").isEnabled(), true);
  await click("独立试玩");
  await click(/登上渡船/);
  assert.match(await body(), /最后一班船/);
  await click("返回工作台");
  await click("撤销");
  await click("简单编辑");
  await click("选项");
  await field("登上渡船").selectOption("grounded");
  await click("独立试玩");
  await click("确认重开");
  await click(/登上渡船/);
  assert.match(await body(), /搁浅/);

  await finish();
});

scenario("无效输入、中文组合输入、关闭确认与恢复", async () => {
  await go(1240, 790);
  await click("展示河岸棋盘");
  await click("用它创作");
  await click("行动");
  const el = field("稳走费用");
  await el.fill("-");
  await click("高级编辑");
  assert.equal(await el.inputValue(), "-");
  await click("独立试玩");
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
  await click("简单编辑");
  assert.equal(await field("稳走费用").inputValue(), "7");
  await snap("badInput");

  await protectedCopy;
  await page.reload();
  await click("我的项目");
  await click("草稿箱");
  await click(/恢复草稿/);
  await click("行动");
  assert.equal(await field("稳走费用").inputValue(), "7");
  await click("保存项目");
  await visible("保存为项目");
  await click("取消");
  await finish();
});

scenario("窄屏触控、防塔建造、退一步、原局与重新运行", async () => {
  await go(390, 844, "light", true);
  await page.locator("#layout").click();
  await btn("展示峡谷塔防").tap();
  await btn("用它创作").tap();
  await btn("独立试玩").tap();
  await btn(/建造中线炮塔 · 4 补给/).tap();
  assert.match(await body(), /补给\s*1\b/);
  await snap("tower-touch");
  await btn("开启下一波").tap();
  await btn("推进一轮").first().tap();
  await click("退一步");
  await click("文字视图");
  assert.match(await body(), /补给\s*1\b/);
  await click("返回工作台");
  await field("起始补给").fill("3");
  await field("起始补给").press("Enter");
  await click("继续原局");
  assert.match(await body(), /补给\s*1\b/);
  await click("返回工作台");
  await click("独立试玩");
  await click("保留原局");
  await click("继续原局");
  assert.match(await body(), /补给\s*1\b/);
  await click("返回工作台");
  await click("独立试玩");
  await click("确认重开");
  assert.equal(await btn(/建造中线炮塔 · 4 补给/).isDisabled(), true);
  await click("重新运行");
  assert.match(await body(), /补给\s*3\b/);
  await finish();
});

scenario("普通布局、新建、保存、解除登记、从目录重新登记", async () => {
  await go(1260, 820);
  await page.locator("#layout").click();
  await click("新建游戏");
  await click("新建本地项目");
  await field("起始内容").selectOption({ label: "峡谷塔防" });
  await field("玩法版本").selectOption({ label: "背水一战" });
  assert.equal(await field("城防耐久").inputValue(), "1");
  await field("项目名称").fill("山口试验");
  await field("起始补给").fill("8");
  assert.equal(
    await field("玩法版本").locator("option:checked").innerText(),
    "自定义开局",
  );
  await click("选择目录");
  await click("创建项目");
  assert.equal(await field("起始补给").inputValue(), "8");
  assert.equal(await field("城防耐久").inputValue(), "1");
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
  await click("山口试验更多操作");
  await click("移出项目库");
  await click("确认");
  await btn("山口试验更多操作").waitFor({ state: "detached" });
  assert.equal(await readFile(file, "utf8"), before);
  await page.locator("#directory").selectOption("山口试验");
  await click("打开项目");
  await click("选择目录");
  assert.equal(await field("起始补给").inputValue(), "6");
  assert.equal(await readFile(file, "utf8"), before);
  await click("独立试玩");
  await visible("峡谷塔防");
  await click(/建造中线炮塔 · 4 补给/);
  assert.match(await body(), /补给\s*2\b/);
  await finish();
});

scenario("首存中断重试、外部冲突与另存副本", async () => {
  await go(1240, 810);
  await click("展示河岸棋盘");
  await click("用它创作");
  await click("行动");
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
  await click("独立试玩");
  await click("返回工作台");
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
  await click("打开项目");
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
  await click("新建游戏");
  await click(/从空白开始/);
  const tree = (name) =>
    app.locator(".gs-explorer").getByRole("button", { name, exact: true });
  const sceneRule = async () => {
    await tree("第一关").click();
    await click("规则");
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
  await click("独立试玩");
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

async function fits(locator) {
  const bounds = await locator.evaluate((el) => [
    el.clientWidth,
    el.scrollWidth,
  ]);
  assert.ok(
    bounds[0] >= bounds[1] - 1,
    "Unexpected horizontal overflow " + bounds,
  );
}
async function waitForCover() {
  await app.locator('.gs-banner .gs-painting[style*="blob:"]').waitFor();
}
scenario("新版 · 模板版本、自定义、续玩和工作台自动复测", async () => {
  await go(1280, 720);
  const before = await readdir(parent);
  await fits(app.locator(".gs-library"));
  const strip = await btn("展示雾灯渡口").boundingBox();
  assert.ok(strip.y + strip.height <= 720, "三个封面应在首屏可见");
  await snap("home-720");
  await click("展示峡谷塔防");
  await click("查看玩法与版本");
  await click("玩法与可编辑内容");
  await visible("创作时还能改什么");
  await click("返回玩法版本");
  await click("补给紧缺");
  assert.match(await body(), /还差 1 补给/);
  await snap("template");
  await click("自定义开局");
  await field("起始补给").fill("");
  assert.ok(await btn("开始试玩").isDisabled());
  await field("起始补给").fill("5");
  await click("收起设置");
  await click("背水一战");
  await click("上次自定义");
  await click("开始试玩");
  assert.equal(await app.locator('[data-layout="side"]').count(), 1);
  await click("建造中线炮塔 · 4 补给");
  await click("开启下一波");
  await snap("defense");
  await click("返回探索");
  await click("继续试玩");
  assert.match(await body(), /2 步/);
  assert.deepEqual(await readdir(parent), before);
  await click("改成我的游戏");
  const stage = app.getByRole("region", { name: "实时试玩", exact: true });
  assert.ok(await stage.isVisible());
  await click("防塔");
  await field("选择编辑对象").selectOption({ label: "中线炮塔" });
  await click("增加中线炮塔造价");
  assert.match(await body(), /已复测 2 步 · 补给 1 → 0/);
  assert.equal(await field("中线炮塔造价").count(), 1);
  assert.equal(await field("北岸弩塔射程").count(), 0);
  await snap("inline");
  await click("增加中线炮塔造价");
  assert.match(await body(), /第 1 步停止.*6 补给/);
  assert.match(await app.locator(".gs-probe").innerText(), /补给还差 1/);
  await snap("blocked");
  await click("查看试跑记录");
  assert.match(
    await app.locator(".gs-ledger").innerText(),
    /第 1 步停止.*6 补给/,
  );
  await click("关闭记录");
  await click("中线炮塔造价调至 5");
  assert.match(await body(), /已复测 2 步/);
  await click("撤销");
  assert.match(await body(), /第 1 步停止/);
  await click("定位原因");
  await btn("编辑规则").waitFor();
  assert.ok(await stage.isVisible());
  await click("撤销");
  assert.match(await body(), /已复测 2 步/);
  await click("展开试玩");
  await click("推进一轮");
  await click("返回工作台");
  assert.match(await btn("查看试跑记录").innerText(), /3/);
  await click("重新开始试玩");
  await click("返回本局");
  await click("试玩上一步");
  assert.match(await btn("查看试跑记录").innerText(), /2/);
  await click("查看试跑记录");
  assert.match(await app.locator(".gs-ledger").innerText(), /中线炮塔/);
  await click("关闭记录");
  await click("回到场景");
  await click("展开逻辑图");
  await visible("不满足，跳过此规则");
  await snap("logic");
  await click("修改这条规则");
  await btn("关闭面板").waitFor();
  await click("关闭面板");
  await click("回到场景");
  await click("规则库");
  assert.equal(await field("添加到组件").inputValue(), "center-tower");
  await field("添加到组件").selectOption("north-tower");
  await click("关闭面板");
  await click("简单编辑");
  assert.equal(await field("中线炮塔造价").inputValue(), "5");
  await finish();
});

scenario("新版 · 项目取景、重命名、封面复制、筛选和重开", async () => {
  await go(1320, 860);
  await click("展示河岸棋盘");
  await click("用它创作");
  await click(/切换项目 · 河岸棋盘/);
  await click("调整封面");
  await click("场景取景");
  await field("封面焦点").press("ArrowRight");
  await field("封面缩放").press("ArrowRight");
  await click("取消");
  await click("继续调整");
  await snap("framing");
  await click("应用封面");
  await click("保存项目");
  await field("项目名称").fill("商路手记");
  await click("选择目录");
  await confirmSave();
  await finish();
  await waitForCover();
  const file = join(parent, "商路手记", "project.json");
  const stored = async () => JSON.parse(await readFile(file, "utf8"));
  assert.deepEqual((await stored()).cover, {
    source: "scene",
    x: 52,
    y: 50,
    zoom: 101,
  });
  await click("调整封面");
  await click("项目素材");
  await field("封面图片").selectOption("riverbank");
  await click("应用封面");
  await dialog().waitFor({ state: "detached" });
  await waitForCover();
  assert.equal((await stored()).cover.assetId, "riverbank");
  await click("商路手记更多操作");
  await click("重命名");
  await field("项目名称").fill("运河商旅");
  await click("确认重命名");
  await btn("运河商旅更多操作").waitFor();
  assert.equal((await stored()).name, "运河商旅");
  await click("运河商旅更多操作");
  await click("创建副本");
  await field("项目名称").fill("支线商旅");
  await click("选择目录");
  await confirmSave();
  await finish();
  await waitForCover();
  const copy = JSON.parse(
    await readFile(join(parent, "支线商旅", "project.json"), "utf8"),
  );
  assert.deepEqual(copy.cover, (await stored()).cover);
  await field("搜索项目").fill("商旅");
  await field("项目排序").selectOption("name");
  await btn("展示运河商旅").waitFor();
  await click("展示运河商旅");
  await waitForCover();
  await snap("projects");
  await field("搜索项目").fill("不存在的项目");
  await visible("没有匹配的项目");
  await click("清除搜索");
  await click("继续编辑");
  await click(/切换项目 · 运河商旅/);
  await click("调整封面");
  assert.equal(await field("封面图片").inputValue(), "riverbank");
  await click("取消");
  await finish();
});

scenario("新版 · 手机首页、剧情对话、实时试玩和对象联动", async () => {
  await go(390, 844, "dark", true);
  await fits(app.locator(".gs-library"));
  await snap("mobile-explore");
  await click("展示雾灯渡口");
  await click("立即试玩");
  await app.locator('[data-layout="dialogue"]').waitFor();
  await snap("mobile-dialogue");
  await fits(app.locator(".gs-workspace"));
  await click(/登上渡船/);
  await click("改成我的游戏");
  await click("编辑「最后一班船」");
  await field("最后一班船").waitFor();
  await click("收起试玩画面");
  await click("选项");
  await click("显示试玩画面");
  await fits(app.locator(".gs-simple"));
  await snap("mobile-inline");
  await click("回到场景");
  await click("关闭项目");
  await click("展示峡谷塔防");
  await click("用它创作");
  await click(/^中线炮塔 · 第/);
  assert.equal(await field("中线炮塔造价").inputValue(), "4");
  await click("下一个对象");
  assert.equal(await field("北岸弩塔造价").inputValue(), "3");
  await click("高级编辑");
  await click("实时试玩");
  await btn("展开试玩").waitFor();
  await click("属性和规则");
  await visible("属性");
  await finish();
});

scenario("新版 · 商路复测、追加操作、撤销和原局恢复", async () => {
  await go(1380, 900);
  await click("展示河岸棋盘");
  await click("立即试玩");
  await app.locator('[data-layout="bottom"]').waitFor();
  await snap("board");
  await click(/稳走 1 格/);
  await click("改成我的游戏");
  await click("编辑「果园货站」");
  assert.equal(await field("果箱进价").inputValue(), "12");
  await click("行动");
  assert.match(await app.locator(".gs-probe").innerText(), /资金 60 → 45/);
  await field("稳走费用").fill("6");
  assert.match(await app.locator(".gs-probe").innerText(), /资金 60 → 42/);
  assert.match(await body(), /已复测 1 步 · 资金 45 → 42/);
  await click("展开试玩");
  await click(/赶路 2 格/);
  await click("返回工作台");
  await click("增加稳走费用");
  assert.match(await body(), /已复测 2 步/);
  await click("恢复基准局");
  assert.equal(await app.locator(".gs-live").count(), 0);
  await click("继续原局");
  assert.match(await body(), /原局快照 · 2 步/);
  await finish();
});

scenario("新版 · 切换项目时分别保留编辑历史和试玩进度", async () => {
  await go(1280, 810);
  await click("展示雾灯渡口");
  await click("用它创作");
  await click("保存项目");
  await field("项目名称").fill("渡口小记");
  await click("选择目录");
  await confirmSave();
  await finish();
  await click("探索游戏");
  await click("展示河岸棋盘");
  await click("用它创作");
  await click("行动");
  await fill("稳走费用", 8);
  await click("实时试玩");
  await click(/稳走 1 格 · 8 资金/);
  await click("切换项目 · 河岸棋盘");
  await click("切换到渡口小记");
  await fill("起始潮汐余量", 9);
  await click("切换项目 · 渡口小记");
  await snap("switch");
  await click("切回河岸棋盘");
  assert.equal(await field("稳走费用").inputValue(), "8");
  assert.match(await btn("查看试跑记录").innerText(), /1/);
  assert.match(await body(), /资金\s*40/);
  await click("撤销");
  assert.match(await body(), /资金\s*40 → 45/);
  await click("关闭项目");
  assert.equal(await field("起始潮汐余量").inputValue(), "9");
  await click("撤销");
  assert.equal(await field("起始潮汐余量").inputValue(), "5");
  await finish();
});

scenario("新版 · 窄屏隐藏高级画布时暂停逻辑时钟", async () => {
  await go(1150, 760);
  await click("新建游戏");
  await click(/从空白开始/);
  await app
    .locator(".gs-explorer")
    .getByRole("button", { name: "我的游戏", exact: true })
    .click();
  await field("启用逻辑时钟").check();
  await click("实时试玩");
  await btn("暂停").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await click("属性和规则");
  const state = app.locator(".gs-live-bar strong");
  await state.filter({ hasText: "已暂停" }).waitFor({ state: "attached" });
  await click("实时试玩");
  await btn("继续游戏").waitFor();
  await click("推进一刻");
  await click("继续游戏");
  await btn("暂停").waitFor();
  await finish();
});

scenario("新版 · 窄屏塔防、取景联动及平板切换", async () => {
  await go(320, 640, "dark", true);
  await fits(app.locator(".gs-library"));
  await click("展示峡谷塔防");
  await click("查看玩法与版本");
  await fits(app.locator(".gs-details"));
  await click("自定义开局");
  await click("增加城防耐久");
  await fits(app.locator(".gs-details"));
  await snap("compact-opening");
  await click("开始试玩");
  await click("建造中线炮塔 · 4 补给");
  await click("开启下一波");
  await fits(app.locator(".gs-player-header"));
  await fits(app.locator(".gs-player"));
  await snap("compact-play");
  await click("改成我的游戏");
  await fits(app.locator(".gs-edit-header"));
  await fits(app.locator(".gs-live-bar"));
  await snap("compact-test");
  await click(/^中线炮塔 · 第/);
  await click("编辑「中线炮塔」");
  assert.equal(await field("中线炮塔造价").inputValue(), "4");
  await click("收起试玩画面");
  await app.locator(".gs-live-game").waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 820, height: 720 });
  await app.locator(".gs-live-game").waitFor({ state: "visible" });
  await click("回到场景");
  await fits(app.locator(".gs-simple"));
  await snap("tablet-scene");
  await click("高级编辑");
  await fits(app.locator(".gs-advanced"));
  await fits(app.locator(".gs-rule-flow"));
  await snap("tablet-advanced");
  await finish();
});

scenario("新版 · 不同模板各自保留本局，换开局前确认", async () => {
  await go(1160, 770);
  await click("展示峡谷塔防");
  await click("立即试玩");
  await click("玩法说明");
  await click("返回本局");
  await click("建造北岸弩塔 · 3 补给");
  await click("重新运行");
  await click("返回本局");
  await click("返回探索");
  await click("展示雾灯渡口");
  await click("立即试玩");
  await click(/登上渡船/);
  await click("返回探索");
  await click("展示峡谷塔防");
  await click("继续试玩");
  assert.match(await body(), /补给\s*2\b/);
  await click("返回探索");
  await click("查看玩法与版本");
  await click("补给紧缺");
  await click("开始试玩");
  await click("保留原局");
  await click("标准守城");
  await click("继续试玩");
  assert.match(await body(), /补给\s*2\b/);
  await click("返回探索");
  await click("补给紧缺");
  await click("开始试玩");
  await click("开始新一局");
  assert.match(await body(), /补给\s*3\b/);
  await click("返回探索");
  await click("返回探索");
  await click("展示雾灯渡口");
  await click("继续试玩");
  assert.match(await body(), /最后一班船/);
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
