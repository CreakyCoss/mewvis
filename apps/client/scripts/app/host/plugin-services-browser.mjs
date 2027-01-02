import assert from "node:assert/strict";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { packApplication } from "@mewvis/plugin-dev/tooling";
import { build } from "esbuild";
import { pluginFixture } from "../../../../server/test/support/plugin-runtime.mjs";
import { item, ref, request, host } from "../../../../../packages/plugin/host/test/fixtures/items.mjs";
const playwright = await import(process.env.MEWVIS_PLAYWRIGHT_MODULE ?? "playwright");
const clientRoot = fileURLToPath(new URL("../../../", import.meta.url));
const common = { absWorkingDir: clientRoot, bundle: true, write: false, minify: true, target: "es2022" };
const parent = await build({
  ...common,
  format: "esm",
  entryPoints: ["scripts/app/host/plugin-services-fixture.tsx"],
  plugins: [
    {
      name: "raw",
      setup(builder) {
        builder.onResolve({ filter: /\?raw$/ }, async (args) => {
          const file = await builder.resolve(args.path.slice(0, -4), {
            resolveDir: args.resolveDir,
            kind: "import-statement",
          });
          return { path: file.path, namespace: "raw", errors: file.errors };
        });
        builder.onLoad({ filter: /.*/, namespace: "raw" }, async ({ path }) => ({
          contents: await readFile(path, "utf8"),
          loader: "text",
        }));
      },
    },
  ],
});
const child = await build({
  ...common,
  format: "iife",
  stdin: {
    resolveDir: clientRoot,
    contents: `
    import {getApplicationHost} from "@mewvis/plugin-sdk/browser";
    const api = getApplicationHost();
    const ref = ${JSON.stringify(ref)};
    const controller = new AbortController();
    const read = (key, method=ref) => api.services.read(method,{ref:key},{signal:controller.signal});
    window.fixture = {
      rss:(method,input)=>api.services.read({service:"rss.articles",major:1,method},input),
      available:()=>!!api.services,
      supports:()=>api.services?.supports(ref)??false,
      read,
      legacy:async ()=>(await api.executeTool("legacy_fixture")).value,
      start:()=>{window.pending=read("a")},
      cancel:()=>controller.abort(),
      forged:()=>read("a",{...ref,applicationId:"@test/dashboard"}),
      write:()=>read("a",{...ref,method:"write"}),
      identity:()=>api.getHost(),
    };
  `,
  },
});
const bundles = { parent: parent.outputFiles[0].text, child: child.outputFiles[0].text };

for (const engine of (process.env.MEWVIS_VIEW_TEST_BROWSERS ?? "chromium,webkit").split(",")) {
  test(
    engine + " · slash application reference, read-only capability details and an independent read-only dashboard",
    async (t) => {
      let sourceRef;
      const { root, url, apps } = await pluginFixture(t, 12000, {
        ...bundles,
        async configure(services, folder) {
          await packApplication({
            source: join(clientRoot, "../plugins/builtins/rss-reader"),
            outDir: join(folder, "apps/rss-reader"),
            quiet: true,
          });
          const apps = services.applications;
          const app = await apps.packages.get("@mewvis/rss-reader");
          const file = join(folder, "apps/page-dashboard/package.json");
          const dashboard = JSON.parse(await readFile(file, "utf8"));
          dashboard.mewvis.requires = [{ service: "rss.articles", major: 1, methods: ["search"] }];
          dashboard.mewvis.optional = [{ service: "missing.feed", major: 1, methods: ["list"] }];
          await writeFile(file, JSON.stringify(dashboard));
          const directory = app.services.find((item) => item.method === "list");
          const [tool] = apps.declaredServices.tools("test", app, [directory], new AbortController().signal);
          const { sources } = await tool.execute({}, new AbortController().signal);
          sourceRef = sources.find((s) => s.source === "少数派").sourceRef;
        },
      });
      const browser = await playwright[engine].launch({ headless: true });
      try {
        const page = await browser.newPage({ viewport: { width: 390, height: 660 } });
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.setDefaultTimeout(8000);
        await page.goto(url + "?workspacePath=" + encodeURIComponent(root));
        const editor = page.getByRole("textbox", { name: "对话内容" });
        await editor.click();
        await page.keyboard.insertText("/订阅源 少数");
        await page.getByRole("option", { name: /少数派/ }).waitFor();
        await page.keyboard.press("Enter");
        await page.locator('[data-plugin-reference="@mewvis/rss-reader"]').waitFor();
        const scoped = JSON.parse(await page.locator("output").innerText());
        assert.deepEqual(scoped.blocks[0].target, {
          pluginId: "@mewvis/rss-reader",
          referenceId: "subscription",
          resourceIds: [sourceRef],
        });
        assert.equal(scoped.blocks[0].name, "订阅源 / 少数派");
        await page.reload();
        await editor.click();
        await page.keyboard.type("/RSS");
        await page.getByRole("option", { name: /RSS.*列出订阅、搜索和阅读文章/ }).waitFor();
        await page.keyboard.press("Enter");
        await page.locator('[data-plugin-reference="@mewvis/rss-reader"]').waitFor();
        await page.keyboard.insertText("少数派最近有什么更新？");
        await page.waitForFunction(() => document.querySelector("output")?.textContent.includes("最近有什么更新"));
        const draft = JSON.parse(await page.locator("output").innerText());
        assert.equal(draft.text, "/RSS 少数派最近有什么更新？");
        assert.deepEqual(draft.blocks[0], {
          type: "plugin-reference",
          target: { pluginId: "@mewvis/rss-reader", referenceId: "reader", resourceIds: [] },
          name: "RSS",
        });
        await page.locator('span[title="RSS"]').last().waitFor();
        const details = page.getByRole("button", { name: "详情与权限" });
        await details.click();
        const section = page.getByRole("region", { name: "对外能力" });
        await section.waitFor();
        assert.equal(await section.getByRole("listitem").count(), 3);
        assert.equal(await section.getByText("工作区对话", { exact: true }).count(), 3);
        assert.equal(await section.getByText("其他应用", { exact: true }).count(), 3);
        assert.equal(await page.getByText(/暂未开放|工具授权|对话可用能力/).count(), 0);
        assert.equal(await page.getByRole("switch").count(), 0);
        await page.getByText("应用内部工具").click();
        await page.getByText("rss_fetch", { exact: true }).waitFor();
        assert.equal(await page.getByRole("checkbox").count(), 0);
        await page.getByRole("button", { name: "完成" }).click();
        const connection = await apps.data.connect("@mewvis/rss-reader");
        const feed = { url: "https://sspai.com/feed", name: "少数派", category: "" };
        const item = {
          id: "private",
          feedUrl: feed.url,
          title: "看板可见标题",
          source: "",
          received: 100,
          summary: "私人摘要",
          content: "私人内容",
          contentHtml: "",
          link: "",
          author: "",
          published: "",
        };
        const stored = await apps.data.request(connection, {
          version: 1,
          method: "storage.setItem",
          params: {
            key: "rss:feed:v1:" + encodeURIComponent(feed.url),
            value: { version: 1, feed, articles: [item], updated: 1 },
          },
        });
        assert.ok(stored.ok);
        await page.getByRole("button", { name: "dashboard", exact: true }).click();
        const frame = await (await page.waitForSelector("iframe")).contentFrame();
        await frame.waitForFunction(() => window.fixture?.available());
        const search = () => frame.evaluate((ref) => window.fixture.rss("search", { sourceRef: ref }), sourceRef);
        const result = await search();
        assert.equal(result.value.items[0].title, item.title);
        assert.doesNotMatch(JSON.stringify(result), /私人|sspai\.com/);
        const bodyResult = await frame.evaluate(
          (ref) => window.fixture.rss("read", { articleRef: ref }),
          result.value.items[0].articleRef,
        );
        assert.equal(bodyResult.ok, false);
        assert.deepEqual(await search(), result);
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
      }
    },
  );

  test(engine + " · isolated application services through the actual frame and HTTP server", async (t) => {
    const { dir, url, apps, control, workbench, marker, mode, commands } = await pluginFixture(t, 12000, bundles);
    const dashboard = await control.bindPage("@test/dashboard");
    await control.bindPage("@test/other");
    await assert.rejects(control.bindPage("@test/unregistered"), { code: "PLUGIN_PAGE_DENIED" });
    dashboard.grant(["a"]);
    const browser = await playwright[engine].launch({ headless: true });
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.setDefaultTimeout(9000);
      await page.goto(url);
      const change = async (name) => {
        const previous = page.frames()[1];
        const detached = previous && page.waitForEvent("framedetached", { predicate: (frame) => frame === previous });
        await page.getByRole("button", { name, exact: true }).click();
        if (detached) await detached;
        if (name === "close") return page.locator("iframe").waitFor({ state: "detached" });
        const handle = await page.waitForSelector("iframe");
        const frame = await handle.contentFrame();
        await frame.waitForFunction(() => window.fixture?.identity());
        return frame;
      };
      const waitForRead = async (frame) => {
        for (const name of ["started", "cancelled"]) await rm(join(dir, name), { force: true });
        await mode("wait");
        await frame.evaluate(() => window.fixture.start());
        return marker("started");
      };
      const cancelled = async (pid) => {
        assert.equal(await marker("cancelled"), pid);
        await mode("normal");
      };
      let board = await change("dashboard");
      assert.deepEqual(await board.evaluate(() => window.fixture.legacy()), { label: "legacy" });
      assert.equal(await board.evaluate(() => window.fixture.supports()), true);
      assert.deepEqual(await board.evaluate(() => window.fixture.read("a")), item);
      assert.deepEqual(await workbench.call(request()), item);
      const denied = await board.evaluate(() => window.fixture.read("b"));
      assert.equal(denied.code, "DENIED");
      assert.deepEqual(await board.evaluate(() => window.fixture.read("unknown")), denied);
      assert.equal((await board.evaluate(() => window.fixture.forged())).code, "INVALID_REQUEST");
      assert.equal((await board.evaluate(() => window.fixture.write())).ok, false);
      assert.doesNotMatch(
        JSON.stringify(await board.evaluate(() => window.fixture.identity())),
        /"(?:serviceConnection|installationId|token|grants?)":/i,
      );
      assert.equal((await marker("calls")).trim().split("\n").length, 2);

      let pid = await waitForRead(board);
      dashboard.revoke();
      assert.equal((await board.evaluate(() => window.pending)).code, "REVOKED");
      await cancelled(pid);
      assert.equal(await board.evaluate(() => window.fixture.supports()), false);
      assert.deepEqual(await board.evaluate(() => window.fixture.read("a")), denied);
      assert.deepEqual(await workbench.call(request()), item);
      dashboard.grant(["a"]);

      pid = await waitForRead(board);
      await board.evaluate(() => window.fixture.cancel());
      assert.equal((await board.evaluate(() => window.pending)).code, "CANCELLED");
      await cancelled(pid);
      await change("close");
      board = await change("dashboard");
      pid = await waitForRead(board);
      const other = await change("other");
      await cancelled(pid);
      assert.equal(await other.evaluate(() => window.fixture.supports()), false);
      assert.deepEqual(await other.evaluate(() => window.fixture.read("a")), denied);
      assert.equal((await other.evaluate(() => window.fixture.forged())).code, "INVALID_REQUEST");
      board = await change("dashboard");
      pid = await waitForRead(board);
      await change("close");
      await cancelled(pid);
      for (const target of ["preview", "unregistered"]) {
        const frame = await change(target);
        assert.equal(await frame.evaluate(() => window.fixture.available()), false);
      }

      board = await change("dashboard");
      dashboard.revoke();
      await apps.host.stop();
      await control.rebind();
      assert.equal((await board.evaluate(() => window.fixture.read("a"))).code, "REVOKED");
      assert.deepEqual(await control.connect(host).call(request()), item);
      await change("close");
      board = await change("dashboard");
      assert.deepEqual(await board.evaluate(() => window.fixture.read("a")), denied);
      dashboard.grant(["a"]);
      assert.deepEqual(await board.evaluate(() => window.fixture.read("a")), item);
      control.close();
      assert.equal((await board.evaluate(() => window.fixture.read("a"))).code, "REVOKED");
      await change("close");
      board = await change("dashboard");
      assert.equal(await board.evaluate(() => window.fixture.available()), false);
      assert.deepEqual(await board.evaluate(() => window.fixture.legacy()), { label: "legacy" });
      assert.equal(
        commands.names.some((name) => /grant.*service|revoke.*service/.test(name)),
        false,
      );
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}
