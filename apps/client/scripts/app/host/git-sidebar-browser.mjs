import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { nativeUI } from "../native-plugins.mjs";
import { startServer } from "../../../../server/dist/server.js";
const playwright = await import(process.env.MEWVIS_PLAYWRIGHT_MODULE ?? "playwright");
const clientRoot = fileURLToPath(new URL("../../../", import.meta.url));
const native = await nativeUI();
const fixture = await build({
  plugins: [
    {
      name: "native-plugins",
      setup(builder) {
        builder.onResolve({ filter: /^virtual:mewvis-native-plugins$/ }, ({ path }) => ({ path, namespace: "native" }));
        builder.onLoad({ filter: /.*/, namespace: "native" }, () => ({
          contents: native.script,
          resolveDir: clientRoot,
        }));
      },
    },
  ],
  absWorkingDir: clientRoot,
  jsx: "automatic",
  bundle: true,
  write: false,
  minify: true,
  target: "es2022",
  format: "esm",
  entryPoints: ["scripts/app/host/git-sidebar-fixture.tsx"],
});
const stylesheet = join(clientRoot, "src", "App.css");
const style = await postcss([tailwind({ base: clientRoot })]).process(
  (await readFile(stylesheet, "utf8")) + "\n" + native.styles,
  {
    from: stylesheet,
  },
);
const css = await build({
  stdin: { contents: style.css, loader: "css", resolveDir: dirname(stylesheet) },
  bundle: true,
  write: false,
  loader: { ".woff2": "dataurl", ".woff": "dataurl" },
});
const actionURL = "/commands/invoke_workspace_plugin_action";
const commandName = (r) =>
  r.url().endsWith(actionURL) ? "plugin:" + r.postDataJSON().input.action : r.url().split("/").pop();
const status = "plugin:status";
const git = (cwd, ...args) =>
  execFileSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "commit.gpgSign=false", ...args], {
    cwd,
    encoding: "utf8",
  }).trim();

for (const engine of (process.env.MEWVIS_VIEW_TEST_BROWSERS ?? "chromium,webkit").split(",")) {
  test(engine + " · Git session sidebar", async (t) => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "mewvis-sidebar-")));
    let server, browser;
    t.after(async () => {
      try {
        await browser?.close();
      } finally {
        try {
          await server?.close();
        } finally {
          await rm(root, { recursive: true, force: true });
        }
      }
    });
    const webRoot = join(root, "web"),
      bundledPluginsPath = join(root, "builtins");
    await mkdir(webRoot);
    await mkdir(bundledPluginsPath);
    await cp(join(clientRoot, "../plugins/builtins/git/dist/mewvis"), join(bundledPluginsPath, "git"), {
      recursive: true,
    });
    await writeFile(
      join(webRoot, "index.html"),
      `<meta charset="utf-8"><style>${css.outputFiles[0].text}</style><div class="flex h-screen justify-end" id="root"></div><script type="module" src="/fixture.js"></script>`,
    );
    await writeFile(join(webRoot, "fixture.js"), fixture.outputFiles[0].contents);
    server = await startServer({
      token: "isolated-git-sidebar-token-000000",
      port: 0,
      webRoot,
      runtime: {
        cliPath: join(clientRoot, "../server/test/support/fixtures/runtime.mjs"),
        dataDir: join(root, "data"),
        bundledPluginsPath,
      },
    });
    browser = await playwright[engine].launch({ headless: true });
    const dir = join(root, "repo");
    await mkdir(dir);
    git(dir, "init", "-b", "main");
    git(dir, "config", "user.name", "Tester");
    git(dir, "config", "user.email", "test@example.org");
    await writeFile(join(dir, "file.txt"), "initial\n");
    git(dir, "add", ".");
    git(dir, "commit", "-m", "initial");
    const errors = [];
    for (let iteration = 0; iteration < Number(process.env.MEWVIS_GIT_SAMPLES ?? 1); iteration++) {
      const page = await browser.newPage();
      page.on("pageerror", (e) => errors.push(e.message));
      page.setDefaultTimeout(14000);
      const calls = [];
      const durations = [];
      page.on("requestfinished", (r) => {
        if (r.url().endsWith(actionURL)) {
          const { responseEnd, requestStart } = r.timing();
          durations.push(responseEnd - requestStart);
        }
      });
      page.on("request", (r) => {
        if (r.url().includes("/api/commands/")) calls.push(commandName(r));
      });
      const start = performance.now();
      await page.goto(server.url + "?workspace=" + encodeURIComponent(dir));
      const open = page.getByRole("button", { name: "显示版本" });
      await page.waitForFunction(() => document.querySelector('button[aria-label="显示版本"]')?.offsetWidth);
      const ready = performance.now();
      assert.deepEqual(
        await page.locator("nav button").evaluateAll((nodes) => nodes.map((n) => n.ariaLabel).slice(0, 3)),
        ["展开右侧面板", "显示文件", "显示版本"],
      );
      assert.equal(calls.includes(status), false);
      const clicked = performance.now();
      await open.click();
      await page.waitForFunction(
        () => document.querySelector('aside textarea[placeholder="输入提交说明"]')?.offsetWidth,
      );
      const shown = performance.now();
      assert.equal(await page.locator("iframe").count(), 0);
      const created = "new" + iteration + ".txt";
      const changed = performance.now();
      await writeFile(join(dir, created), "new\n");
      await page.waitForFunction(
        (name) => Array.from(document.querySelectorAll("aside button")).some((button) => button.textContent === name),
        created,
      );
      const updated = performance.now();
      const versionCalls = calls.filter((c) => c.startsWith("plugin:"));
      t.diagnostic(
        JSON.stringify({
          cold: ready - start,
          first: shown - clicked,
          change: updated - changed,
          versionCalls,
          slowestMs: Math.max(...durations),
          watch: calls.filter((c) => c === "watch_workspace_files").length,
        }),
      );
      assert.equal(calls.filter((c) => c === "watch_workspace_files").length, 1);
      assert.deepEqual(versionCalls, [status, status]);
      await page.close();
    }

    // A sandbox with the same local ID comes first in the catalog. Its position and lease
    // remain independent of the native panel's stable key.
    const sandbox = join(bundledPluginsPath, "another");
    await mkdir(sandbox);
    await writeFile(
      join(sandbox, "package.json"),
      JSON.stringify({
        name: "@test/sandbox",
        version: "1.0.0",
        type: "module",
        mewvis: {
          permissions: [],
          defaultEnabled: true,
          contributes: {
            schemaVersion: 1,
            protocolVersion: 1,
            id: "test.sandbox",
            modules: {
              ui: {
                entry: "./ui.js",
                contributions: [
                  {
                    type: "sidebar",
                    id: "version",
                    title: "示例",
                    icon: "chart",
                    slot: "session.sidebar",
                    view: { id: "version" },
                  },
                ],
              },
            },
          },
        },
      }),
    );
    await writeFile(
      join(sandbox, "ui.js"),
      'export default { id:"test.sandbox", protocolVersion:1, mount(root) {root.textContent="Sandbox ready"} }',
    );
    const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
    page.setDefaultTimeout(6000);
    page.on("pageerror", (e) => errors.push(e.message));
    const empty = join(root, "empty");
    await mkdir(empty);
    await page.goto(server.url + "?workspace=" + encodeURIComponent(empty));
    const button = (name) => page.getByRole("button", { name, exact: true });
    const open = button("显示版本");
    const aside = page.getByRole("complementary", { name: "版本" });
    const message = aside.getByPlaceholder("输入提交说明");
    const file = (name) => aside.getByRole("button", { name, exact: true });
    const row = (name) => file(name).locator("..");
    const refresh = () => aside.getByTitle("刷新版本状态").click();
    const response = (command) => page.waitForResponse((r) => commandName(r.request()) === command && r.ok());
    const switchTo = (path) => page.evaluate((path) => window.setPath(path), path);
    const enable = (enabled) => page.evaluate((enabled) => window.configure("@mewvis/git", { enabled }), enabled);

    await open.waitFor();
    const labels = () => page.locator("nav button").evaluateAll((nodes) => nodes.slice(1).map((n) => n.ariaLabel));
    assert.deepEqual(await labels(), ["显示文件", "显示版本", "显示示例"]);
    await open.click();
    await aside.getByText(/未初始化版本仓库/).waitFor();
    await assert.rejects(readFile(join(empty, ".git", "HEAD")), { code: "ENOENT" });
    const menu = aside.locator('button[aria-haspopup="menu"]').first();
    await menu.click();
    await page.getByText("初始化版本管理", { exact: true }).click();
    await message.waitFor();
    assert.ok(git(empty, "rev-parse", "--is-inside-work-tree"));
    git(empty, "config", "user.name", "Tester");
    git(empty, "config", "user.email", "test@example.org");
    const tracked = join(empty, "file.txt");
    await writeFile(tracked, "original\n");
    await writeFile(join(empty, "gone.txt"), "delete me\n");
    git(empty, "add", ".");
    git(empty, "commit", "-m", "original commit");
    const initialBranch = git(empty, "branch", "--show-current");
    await writeFile(tracked, "modified\n");
    await rm(join(empty, "gone.txt"));
    await writeFile(join(empty, "new.txt"), "added\n");
    await refresh();
    await file("gone.txt").waitFor();
    await file("new.txt").waitFor();
    await file("file.txt").click();
    const dialog = page.getByRole("dialog");
    await dialog.locator("pre").filter({ hasText: "+modified" }).waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await row("new.txt").getByRole("checkbox").click();
    await row("gone.txt").getByRole("checkbox").click();
    await message.fill("only file");
    await Promise.all([response(status), refresh()]);
    await page.waitForFunction(() => !document.querySelector('[title="刷新版本状态"]').disabled);
    assert.equal(await message.inputValue(), "only file");
    assert.equal(await row("new.txt").getByRole("checkbox").getAttribute("aria-checked"), "false");
    await button("提交所选变更").click();
    await file("file.txt").waitFor({ state: "detached" });
    assert.equal(git(empty, "show", "--format=", "--name-only", "HEAD"), "file.txt");
    assert.equal(git(empty, "show", "HEAD:file.txt"), "modified");

    const discard = (name) => row(name).getByTitle("撤销变更").click();
    await discard("new.txt");
    await button("取消").click();
    assert.equal(await readFile(join(empty, "new.txt"), "utf8"), "added\n");
    for (const name of ["new.txt", "gone.txt"]) {
      await discard(name);
      await Promise.all([response("plugin:discard"), button("确认撤销").click()]);
      await page.getByRole("alertdialog").waitFor({ state: "detached" });
      await file(name).waitFor({ state: "detached" });
    }
    assert.equal(git(empty, "status", "--porcelain"), "");
    await menu.click();
    await page.getByText("新建分支", { exact: true }).hover();
    const branch = page.getByPlaceholder("输入分支名称");
    await branch.fill("test-branch");
    await Promise.all([response("plugin:createBranch"), branch.press("Enter")]);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await menu.getByText("test-branch", { exact: true }).waitFor();
    await menu.click();
    await page.getByText("切换分支", { exact: true }).hover();
    await page.getByRole("menuitemradio", { name: new RegExp("^" + initialBranch) }).click();
    await menu.getByText(initialBranch, { exact: true }).waitFor();
    assert.equal(git(empty, "branch", "--show-current"), initialBranch);
    await aside.getByText("历史", { exact: true }).click();
    await aside.getByText("original commit", { exact: true }).click();
    await dialog.getByText("file.txt", { exact: true }).click();
    await button("恢复文件").click();
    await button("取消").click();
    assert.notEqual(await readFile(tracked, "utf8"), "original\n");
    await button("恢复文件").click();
    await Promise.all([response("plugin:restoreFile"), button("确认恢复").click()]);
    await page.getByRole("alertdialog").waitFor({ state: "detached" });
    assert.equal(await readFile(tracked, "utf8"), "original\n");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await aside.getByText("版本", { exact: true }).click();
    await file("file.txt").waitFor();
    await menu.click();
    await page.getByText("切换分支", { exact: true }).hover();
    assert.ok(await page.getByRole("menuitemradio", { name: /test-branch/ }).isDisabled());
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");

    // Arm the hold and click together so the watcher cannot take the held request.
    await message.fill("private message");
    await page.waitForFunction(() => !document.querySelector('[title="刷新版本状态"]').disabled);
    await page.evaluate((command) => {
      const fetch = window.fetch;
      window.fetch = async (...args) => {
        if (
          !String(args[0]).endsWith("/commands/invoke_workspace_plugin_action") ||
          "plugin:" + JSON.parse(args[1].body).input.action !== command
        )
          return fetch(...args);
        window.fetch = fetch;
        const response = await fetch(...args);
        await new Promise((resolve) => {
          window.resumeRequest = resolve;
        });
        return response;
      };
      document.querySelector('[title="刷新版本状态"]').click();
    }, status);
    await page.waitForFunction(() => !!window.resumeRequest);
    await switchTo(dir);
    await menu.getByText("main", { exact: true }).waitFor();
    assert.equal(await message.inputValue(), "");
    await page.evaluate(() => window.resumeRequest());
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await file("file.txt").count(), 0);
    await button("收起右侧面板").click();
    await aside.waitFor({ state: "detached" });
    await button("展开右侧面板").click();
    await menu.getByText("main", { exact: true }).waitFor();
    await message.focus();
    const actions = [];
    page.on("request", (r) => {
      if (r.url().endsWith(actionURL)) actions.push(r.postDataJSON().input.action);
    });
    await enable(false);
    await open.waitFor({ state: "detached" });
    await page.getByRole("complementary", { name: "文件" }).waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), "显示文件");
    assert.deepEqual(await labels(), ["显示文件", "显示示例"]);
    const tree = page.getByRole("complementary", { name: "文件" });
    await writeFile(join(dir, "decoration.txt"), "untracked");
    await tree.getByTitle("刷新文件").click();
    await tree.getByText("decoration.txt", { exact: true }).waitFor();
    assert.equal(await tree.getByText("未跟踪", { exact: true }).count(), 0);
    assert.deepEqual(actions, []);
    await enable(true);
    await open.waitFor();
    await tree.getByText("decoration.txt", { exact: true }).locator("..").getByText("未跟踪").waitFor();
    assert.equal(await button("显示文件").getAttribute("aria-pressed"), "true");
    await page.evaluate(() => (document.body.dataset.fail = "yes"));
    await open.click();
    await aside.getByRole("alert").waitFor();
    await page.getByLabel("聊天输入").fill("still works");
    await page.evaluate(() => delete document.body.dataset.fail);
    await button("重试").click();
    await message.waitFor();
    assert.equal(await page.getByLabel("聊天输入").inputValue(), "still works");
    assert.equal(await page.locator("iframe").count(), 0);
    await Promise.all([response("open_extension_view"), button("显示示例").click()]);
    await page.frameLocator("iframe").getByText("Sandbox ready").waitFor();
    await Promise.all([response("close_extension_view"), open.click()]);
    await message.waitFor();
    assert.equal(await page.locator("iframe").count(), 0);
    assert.deepEqual(errors, []);
  });
}
