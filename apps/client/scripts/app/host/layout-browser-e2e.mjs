import assert from "node:assert/strict";
import { createServer } from "vite";

const playwright = await import(process.env.MEWVIS_PLAYWRIGHT_MODULE ?? "playwright");
const server = await createServer({
  configFile: new URL("../../../vite.config.ts", import.meta.url).pathname,
  server: { host: "127.0.0.1", port: 0, strictPort: false },
});

const visible = (locator) => locator.waitFor({ state: "visible" });
const hidden = (locator) => locator.waitFor({ state: "hidden" });
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1, `${actual} ≈ ${expected}`);
const checkViewport = async (frame, fullscreen, immersive, titleBar) => {
  const expected = {
    fullscreen,
    immersive,
    safeArea: immersive
      ? { top: 40, right: 88, bottom: 0, left: titleBar === "overlay" ? 80 : 0 }
      : { top: 0, right: 0, bottom: 0, left: 0 },
  };
  await frame.waitForFunction(
    (value) => JSON.stringify(window.mewvisApplication?.getHost()?.viewport) === JSON.stringify(value),
    expected,
  );
  const actual = await frame.evaluate(() =>
    Object.fromEntries(
      ["top", "right", "bottom", "left"].map((edge) => [
        edge,
        getComputedStyle(document.documentElement).getPropertyValue(`--mewvis-safe-area-${edge}`).trim(),
      ]),
    ),
  );
  assert.deepEqual(
    actual,
    Object.fromEntries(Object.entries(expected.safeArea).map(([key, value]) => [key, `${value}px`])),
  );
};
try {
  await server.listen();
  const origin = server.resolvedUrls.local[0];
  for (const engine of (process.env.MEWVIS_VIEW_TEST_BROWSERS ?? "chromium").split(",")) {
    const executablePath = process.env[`MEWVIS_VIEW_TEST_${engine.toUpperCase()}_EXECUTABLE`];
    const browser = await playwright[engine].launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
    try {
      for (const titleBar of ["web", "native", "overlay"]) {
        const contentTop = titleBar === "overlay" ? 40 : 0;
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(`${origin}scripts/docs/application-layout.html?titleBar=${titleBar}`);
        const sidebar = page.getByRole("navigation", { name: "应用侧栏" });
        const controls = page.getByRole("group", { name: "应用窗口操作" });
        const applicationHeader = page.locator('header[aria-label="应用导航"]');
        const frameLocator = () => page.locator("iframe[title$='应用界面']");
        await visible(controls);
        await hidden(sidebar);
        await visible(frameLocator());
        const reader = page.frameLocator('iframe[title$="应用界面"]');
        await visible(reader.locator('.chapter-link[data-page="README.md"][aria-current="page"]'));
        await visible(reader.locator(".prose h1").first());
        near((await frameLocator().boundingBox()).x, 0);
        near((await frameLocator().boundingBox()).y, contentTop);
        near((await frameLocator().boundingBox()).width, 1280);
        near((await frameLocator().boundingBox()).height, 800 - contentTop);
        await page.getByRole("link", { name: "退出应用，返回应用列表", exact: true }).click();
        await visible(sidebar);
        await hidden(controls);
        await sidebar.getByRole("link", { name: "文档中心 bundled workspace", exact: true }).click();
        await visible(sidebar);
        await visible(frameLocator());
        assert.equal(await controls.count(), 0, "显式 workspace 保留导航栏");
        near((await frameLocator().boundingBox()).x, 224);
        await sidebar.getByRole("link", { name: "文档中心 bundled workspace immersive-true", exact: true }).click();
        await visible(sidebar);
        await visible(page.getByTitle("文档中心 bundled workspace immersive-true 应用界面", { exact: true }));
        near((await frameLocator().boundingBox()).y, contentTop);
        await checkViewport(await (await frameLocator().elementHandle()).contentFrame(), false, false, titleBar);
        assert.equal(await controls.count(), 0, "workspace 忽略 immersive 配置");

        for (const source of ["bundled", "installed"]) {
          for (const { layout, immersive } of [
            { layout: "default" },
            { layout: "fullscreen" },
            { layout: "default", immersive: true },
            { layout: "fullscreen", immersive: true },
            { layout: "fullscreen", immersive: false },
          ]) {
            const activeImmersive = immersive === true;
            const fullscreenTop = activeImmersive ? 0 : contentTop;
            const name = `文档中心 ${source} ${layout}${immersive === undefined ? "" : ` immersive-${immersive}`}`;
            await sidebar.getByRole("link", { name, exact: true }).click();
            await hidden(sidebar);
            await visible(controls);
            await visible(frameLocator());
            const frame = await (await frameLocator().elementHandle()).contentFrame();
            await frame.waitForFunction(() => window.mewvisApplication?.getHost());
            await checkViewport(frame, true, activeImmersive, titleBar);
            const marker = await frame.evaluate(() => (window.fullscreenTestMarker = Math.random()));
            await frame.evaluate(() => {
              window.viewportEvents = [];
              addEventListener("mewvis:viewport", (event) => window.viewportEvents.push(event.detail));
            });
            const bounds = await frameLocator().boundingBox();
            near(bounds.x, 0);
            near(bounds.y, fullscreenTop);
            near(bounds.width, 1280);
            near(bounds.height, 800 - fullscreenTop);
            if (activeImmersive && titleBar === "overlay") {
              await page.mouse.click(400, 20);
              assert.ok(await page.evaluate(() => window.windowDragCount > 0), "沉浸式保留窗口拖动区域");
            }

            // The transparent area around floating controls must pass clicks through to the app.
            await frame.evaluate(() => {
              const button = document.createElement("button");
              button.textContent = "顶部内容点击验证";
              button.style.cssText =
                "position:fixed;top:var(--mewvis-safe-area-top,0px);left:8px;height:32px;z-index:9999";
              button.onclick = () => {
                window.topContentClicked = true;
              };
              document.body.append(button);
            });
            await frame.getByRole("button", { name: "顶部内容点击验证", exact: true }).click();
            assert.equal(await frame.evaluate(() => window.topContentClicked), true);
            await frame
              .getByRole("button", { name: "顶部内容点击验证", exact: true })
              .evaluate((button) => button.remove());

            await page.getByRole("button", { name: "退出应用全屏", exact: true }).click();
            await visible(sidebar);
            await checkViewport(frame, false, false, titleBar);
            near((await frameLocator().boundingBox()).x, 224);
            near((await frameLocator().boundingBox()).y, contentTop);
            near((await frameLocator().boundingBox()).height, 800 - contentTop);
            assert.equal(await frame.evaluate(() => window.fullscreenTestMarker), marker, "退出全屏不重载沙箱");
            await page.getByRole("button", { name: "进入应用全屏", exact: true }).click();
            await hidden(sidebar);
            await checkViewport(frame, true, activeImmersive, titleBar);
            assert.equal(await frame.evaluate(() => window.viewportEvents.at(-1).fullscreen), true);
            assert.equal(await frame.evaluate(() => window.fullscreenTestMarker), marker, "重新全屏不重载沙箱");

            assert.deepEqual(
              await frame.evaluate(() =>
                window.mewvisApplication.header.set({
                  title: "应用自己的标题与风格",
                  backLabel: "项目列表",
                }),
              ),
              { supported: true },
            );
            await visible(applicationHeader);
            await visible(page.getByRole("button", { name: "返回项目列表", exact: true }));
            near((await frameLocator().boundingBox()).y, activeImmersive ? 0 : 40);
            if (
              process.env.MEWVIS_LAYOUT_SCREENSHOT &&
              titleBar === "overlay" &&
              source === "installed" &&
              layout === "fullscreen" &&
              activeImmersive
            ) {
              await page.screenshot({ path: `${process.env.MEWVIS_LAYOUT_SCREENSHOT}-immersive-${engine}.png` });
              await page.locator("html").evaluate((root) => root.classList.add("dark"));
              await frame.waitForFunction(() => window.mewvisApplication.getHost().theme === "dark");
              await page.screenshot({ path: `${process.env.MEWVIS_LAYOUT_SCREENSHOT}-immersive-dark-${engine}.png` });
              await page.locator("html").evaluate((root) => root.classList.remove("dark"));
            }
            await page.setViewportSize({ width: 520, height: 760 });
            const headerBounds = await applicationHeader.boundingBox();
            const controlBounds = await controls.boundingBox();
            assert.ok(headerBounds.x + headerBounds.width <= controlBounds.x + 1, "应用顶栏与宿主按钮不重叠");
            if (titleBar === "overlay") assert.ok(headerBounds.x >= 80, "为 macOS 窗口按钮保留空间");
            if (process.env.MEWVIS_LAYOUT_SCREENSHOT && titleBar === "overlay" && source === "installed") {
              await page.screenshot({ path: `${process.env.MEWVIS_LAYOUT_SCREENSHOT}-${engine}.png` });
            }
            await page.getByRole("button", { name: "退出应用全屏", exact: true }).click();
            await page.getByRole("button", { name: "进入应用全屏", exact: true }).click();
            assert.equal(await frame.evaluate(() => window.fullscreenTestMarker), marker);
            await frame.evaluate(() => window.mewvisApplication.header.set(null));
            await hidden(applicationHeader);
            near((await frameLocator().boundingBox()).y, fullscreenTop);
            near((await frameLocator().boundingBox()).height, 760 - fullscreenTop);
            if (process.env.MEWVIS_LAYOUT_SCREENSHOT && titleBar === "native" && source === "installed") {
              await page.screenshot({ path: `${process.env.MEWVIS_LAYOUT_SCREENSHOT}-native-${engine}.png` });
            }
            await page.setViewportSize({ width: 1280, height: 800 });

            await page.getByRole("link", { name: "退出应用，返回应用列表", exact: true }).click();
            await visible(sidebar);
            await hidden(controls);
            assert.equal(await frameLocator().count(), 0);
            assert.equal(await applicationHeader.count(), 0, "离开应用清理顶栏");
          }
        }

        // Changing routes from an exited fullscreen app must also release the registration.
        await sidebar.getByRole("link", { name: "文档中心 bundled default immersive-true", exact: true }).click();
        await page.getByRole("button", { name: "退出应用全屏", exact: true }).click();
        await sidebar.getByRole("link", { name: "其他页面", exact: true }).click();
        await visible(sidebar);
        await hidden(controls);
        await visible(page.getByText("其他应用页面", { exact: true }));

        // A declaration invalidated while fullscreen must restore navigation without a user toggle.
        await sidebar.getByRole("link", { name: "文档中心 bundled default immersive-true", exact: true }).click();
        await hidden(sidebar);
        await page.locator('nav[aria-label="应用侧栏"] button').evaluate((button) => button.click());
        await visible(sidebar);
        await hidden(controls);
        await visible(page.getByText("应用 UI 声明无效，已回退到通用页面", { exact: true }));
        assert.deepEqual(errors, []);
        await page.close();
        console.log(
          `${engine} ${titleBar}: fullscreen defaults, opt-in immersion, safe areas, state retention, header and navigation cleanup passed.`,
        );
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
