# 应用界面协议

在 `plugin.config.ts` 中用 `app` 指定独立页面。构建后的 `mewvis.ui` 记录宿主所需的脚本、样式和布局信息。

机器可读定义位于 [application-ui.schema.json](../../packages/plugin/runtime/schema/application-ui.schema.json)。

React 项目可使用 [应用工程工具链](development.md)：页面从 `main/App.tsx` 导出，工具与技能通过 `tools` / `skills` 指向 `plugin/tools.ts` 和 `plugin/skills.ts`，权限和 UI 设置放入 `plugin.config.ts`。工具链生成下列 JS 入口与清单，浏览器通过 SDK 的 `getApplicationHost()` 调用本应用工具，无需手写桥接代码。

## 应用自有页面

一个界面由包内 JS 入口及可选样式表构成。Mewvis 管理应用目录、导航、沙箱、权限桥与通用工具兜底页面；应用负责业务标记、样式与交互。

```json
{
  "mewvis": {
    "app": { "version": 1, "entry": "./index.js" },
    "icon": "./assets/icon.png",
    "cover": "./assets/cover.svg",
    "ui": {
      "version": 1,
      "kind": "sandbox",
      "entry": "./app-ui.js",
      "style": "./app-ui.css",
      "title": "我的应用"
    }
  }
}
```

在工程中执行 `pnpm build`，生成带页面脚本和样式的安装包。

路径必须以 `./` 开头，解析后位于包内，不得经符号链接越界。

`mewvis.icon` 和 `mewvis.cover` 分别指定应用图标和画廊封面。两者均可省略，支持包内 SVG、PNG、WebP、JPEG。图标上限为 256 KiB，封面上限为 1 MiB。React 项目可在 `plugin.config.ts` 中声明这两个字段，打包时工具链会自动复制文件，详见[应用图标和封面](development.md#应用图标和封面)。

内置与外部应用的自带界面默认全屏，`mewvis.ui.layout` 可省略或设为 `"fullscreen"`。宿主收起侧栏，让应用占满窗口工作区，并在顶部保留全屏切换和返回应用列表的入口；退出和重新进入全屏不会重载应用，离开应用或声明失效后恢复导航。需要默认保留导航栏的应用可以声明 `"layout": "workspace"`。已有安装包未声明布局时也使用全屏。此声明不触发操作系统或浏览器的原生全屏。

宿主不显示应用详情栏或沙箱卡片边框。macOS 覆盖式标题栏保留 40 px 窗口拖动区域，全屏操作复用该区域。Windows/Linux 保留原生标题栏；未设置应用公共顶栏时，全屏操作以右上角悬浮按钮组显示，不额外占用内容高度，按钮之外的区域可正常点击。Web 使用相同的悬浮布局。应用主动通过公共顶栏接口显示标题与内部返回按钮时，Windows/Linux 和 Web 才显示 40 px 导航行，全屏操作复用该行。应用加载失败时，宿主显示错误信息；UI 声明无效或未提供自带界面时，使用通用工具页面。

`mewvis.ui.immersive` 是可选布尔值，默认 `false`。显式为 `true` 且处于应用全屏时，iframe 从工作区顶部铺满，公共顶栏也以透明覆盖层显示；macOS 保留顶部窗口拖动区，Windows/Linux 保留原生标题栏。宿主操作默认仅显示图标，悬停或键盘聚焦时显示半透明底。退出全屏、使用 `layout: "workspace"` 或离开应用后恢复常规布局。应用须按宿主提供的安全区避让操作内容，背景可继续铺满；配置和 CSS 示例见[沉浸式顶栏](development.md#沉浸式顶栏)。

未声明 `mewvis.ui` 时，Mewvis 根据工具 JSON Schema 生成通用表单，因此只有自定义流程才需要自带界面。

宿主先安装桥，再执行入口。页面可操作 iframe 内 DOM，仅能调用同一应用注册的工具：

```js
const response = await window.mewvisApplication.executeTool("my_tool", {
  input: "value",
});
console.log(response.value);
```

`executeTool()` 返回 `{ value, content, meta }`。桥还提供：

- `window.mewvisApplication.version`：当前为 `1`。
- `window.mewvisApplication.getHost()`：最近一次宿主描述，包括安全的应用元数据、`light` / `dark` 主题与工具 Schema。
- `getHost().viewport`：可选的 `{ fullscreen, immersive, safeArea: { top, right, bottom, left } }`。安全区以 CSS px 表示，并同步到根元素的 `--mewvis-safe-area-*` 变量；普通布局下全为 0。沉浸式下 `top` 为 40，`right` 为 88，macOS 覆盖式顶栏 `left` 为 80（其他平台为 0），`bottom` 为 0；左右值仅描述顶部条带内的窗口操作预留宽度。
- `window.mewvisApplication.header`：可选的宿主顶栏接口，旧宿主和独立开发预览可能不提供。`header.set({ title, backLabel?, backDisabled? })` 显示 32 px 高的紧凑导航组，包含纯文本标题和可选返回按钮：macOS 放在覆盖式 40 px 顶栏的最右侧；Windows/Linux 和 Web 放在内容区内 40 px 导航行的左侧，不覆盖原生窗口按钮。返回 `{ supported }`；仅在 supported 为 true 后收起应用自己的 header。标题最多 160 字符，返回文案最多 80 字符。`header.subscribe(action => …)` 订阅 `"back"` 操作并返回取消订阅函数，应用自行处理内部导航；`header.set(null)` 清空本 frame 的顶栏。离开应用、重新加载或 frame 离开沙箱时宿主自动清理，macOS 顶栏空白处继续支持拖动窗口。该接口不提供自定义 HTML、窗口拖动或其他应用的导航能力。
- `window.mewvisApplication.openExternal(url)`：由用户操作触发，请求宿主用系统浏览器打开 HTTP(S) 地址，其他协议会被拒绝。
- `window.mewvisApplication.writeClipboardText(text)`：从用户点击操作复制文本，上限 256 KiB，不提供剪贴板读取。共享 Chat 消息与故事酒馆使用 SDK 的同名辅助函数，独立预览回退到浏览器剪贴板。
- `mewvis:ready`：收到宿主描述后触发的窗口事件。
- `mewvis:theme` 在主题变量更新时触发。即使只改变主色或密度，宿主也会同步 CSS 变量并发送事件。`event.detail` 仍为 `light` 或 `dark`。需要读取实际值时可用 `getHost().themeTokens`。
- `mewvis:viewport`：应用全屏或沉浸式状态变化时触发，`event.detail` 为最新 viewport；事件触发前已更新宿主描述与 CSS 安全区变量。

### 可选的只读服务

在 `plugin.config.ts` 中通过 `requires` 或 `optional` 声明服务方法后，内置页面、审核安装的本地包和发布后的项目可以使用 `getApplicationHost().services`。未发布的预览不能使用跨插件服务。必需方法无法解析时页面不会启动，可选方法不可用时由页面提供替代交互。下方 `fixture.items` 只在测试环境登记。

下面的测试看板只读取获准的记录。`supports` 用于决定是否显示入口。授权随时可能被撤销，页面仍需处理读取失败。

```ts
import { getApplicationHost } from "@mewvis/plugin-sdk/browser";

const readItem = async (ref: string, signal: AbortSignal) => {
  const { services } = getApplicationHost();
  const method = { service: "fixture.items", major: 1, method: "read" };
  if (!services || !(await services.supports(method))) return null;

  const result = await services.read<{ ref: string; title: string }>(
    method, { ref }, { signal },
  );
  if (result.ok) return result.value;
  if (result.code === "CANCELLED" || result.code === "REVOKED") return null;
  throw new Error(result.message);
};
```

页面仅传入方法和业务参数。宿主绑定身份，当前页面的连接凭据留在父页面。每个页面最多同时请求 4 次，单个请求上限 256 KiB。关闭页面或切换目标会取消在途读取。详见[只读服务的调用链路](../architecture/extensibility.md#一次读取如何执行)。

### 内置设计系统的只读外观

仅随宿主打包的[设计系统](builtins/design-system-lab.md)可从 `getHost().appearance` 读取已应用的[外观配置](../architecture/design-system.md)（`applied`）和系统明暗模式（`systemMode`），用于在本地切换明暗模式并预览样式。试调数据留在应用内。其他应用和独立开发预览使用公共主题变量。

## 隔离与限制

沙箱使用不透明源和固定 CSP：

- 禁止 fetch 及图片、媒体、字体、frame、object 等外部资源；声明 `embedded-views` 的应用页面仅额外允许本地内嵌视图。
- 不授予表单、弹窗、下载、同源访问和顶层导航能力。
- 允许内联脚本和 CSS，是因为受审计的宿主文档直接嵌入包资源。
- 工具参数必须是 JSON 对象，上限 256 KiB；每个 frame 最多同时调用四个工具。
- 浏览器桥和 Node 宿主都会复核工具归属。

iframe 离开宿主文档后不再展示界面。JS 入口上限 8 MiB，样式表上限 2 MiB（图片、字体内联后的实际大小）。只有 UI 文档读取响应允许 24 MiB，以容纳内联资源及 JSON 编码开销；普通应用工具响应仍限制为 4 MiB，普通 HTTP 响应仍限制为 16 MiB。UI 加载或执行失败不影响工具与技能；无效 UI 声明回退到通用工具台。

浏览器沙箱隔离 DOM 与应用权限，不会将安装包变为不可信数据。宿主侧 Cordis 入口是可执行 Node.js 代码，必须来自受信任来源。

## 内嵌沙箱视图

应用工坊等容器应用可以加载自己管理的 JS/CSS 构建产物，无需将每个小应用安装到 Mewvis 应用列表。创建项目、源码编辑、编译、版本与业务数据管理仍由容器应用负责。宿主只提供浏览器视图隔离与通信，不导入生成的 Node 入口。

在 `plugin.config.ts` 的 `permissions` 中声明 `"embedded-views"`。已声明并启用的应用页面获得 `getApplicationHost().views`，CSP 的 `frame-src` 仅允许 `blob:`；普通应用保持 `frame-src 'none'`。每个子视图通过 `srcdoc` 载入，使用 `sandbox="allow-scripts"` 与不透明源，并设置自己的严格 CSP，禁止网络及外部资源；子视图不获得应用宿主或视图挂载接口。该载入方式兼容 WebKit 对沙箱 Blob 导航的限制。

容器应用挂载示例：

```ts
import { mountApplicationView } from "@mewvis/plugin-sdk/views";
import { getApplicationDataClient } from "@mewvis/plugin-sdk/data";

const storage = getApplicationDataClient().storage;
const view = mountApplicationView(container, {
  id: project.id,
  title: project.name,
  script: build.script,
  style: build.style,
  methods: {
    "state.read": async (_params, { viewId }) =>
      storage.getItem(`mini:${viewId}:state`),
    "state.write": async ({ value }, { viewId, signal }) => {
      signal.throwIfAborted();
      await storage.setItem(`mini:${viewId}:state`, value);
      return null;
    },
  },
  onError: (error) => showError(error.message),
});
await view.ready;
view.postMessage({ selection: "current" });
// 关闭或替换版本时：
view.dispose();
```

子视图的源码在编译时引用 SDK：

```ts
import { getApplicationViewClient } from "@mewvis/plugin-sdk/views";

const client = getApplicationViewClient();
const state = await client.request("state.read");
await client.request("state.write", { value: { count: 1 } });
const unsubscribe = client.subscribe((event) => updateSelection(event));
```

子视图没有 `mewvisApplication`、工作区连接、应用工具目录或聊天权限。容器显式提供方法白名单，运行时按实际 frame 来源及每次挂载的实例标识校验通信；`viewId` 来自挂载身份，子视图参数不能替换它。容器的方法仍须校验业务参数和限定数据范围，不能直接透传任意工具名、存储键或工作区路径。方法白名单在挂载时快照，修改权限需要释放并重新挂载。

单个应用页面最多四个视图，每个视图最多四个并发请求。请求、响应及主动事件上限 256 KiB，方法执行超时 30 秒，启动超时 5 秒，JS/CSS 上限为 8 MiB / 2 MiB。`ready` 在浏览器 bundle 的初始同步执行结束后完成，不代表业务验收通过。主题和公共 CSS tokens 随应用更新；`client.getHost()` 返回当前视图 ID 与主题。

`dispose()` 可重复调用，释放 iframe、监听器并取消进行中的请求。移除容器、iframe 导航、应用卸载或页面关闭也会释放视图。处理函数获得的 `signal` 会在关闭或超时时取消；已完成的外部写入不会自动回滚，运行时不重放请求。替换版本时先释放旧句柄，再用同一项目 ID 挂载新产物。

`pnpm dev` 使用同一视图运行时，子视图同样受沙箱与 CSP 限制，应用数据和聊天仍遵循开发预览的内存语义。声明 `embedded-views` 不开放 Agent 的文件、网络或进程权限。

在 `apps/client` 运行 `pnpm test:app-host:theme` 检查默认限制与显式开启行为；`pnpm test:app-host:views:browser` 用已安装的 Playwright 运行 Chromium 端到端检查。可用 `MEWVIS_PLAYWRIGHT_MODULE` 指定 Playwright 模块路径，`MEWVIS_VIEW_TEST_BROWSERS=chromium,webkit` 同时检查 WebKit；自定义浏览器位置使用 `MEWVIS_VIEW_TEST_WEBKIT_EXECUTABLE` 等对应变量。

## 共享基础组件

宿主和内置应用可以共同依赖工作区包 `design-system`，通过 `design-system/components/ui/button`、`design-system/components/ui/dialog`、`design-system/components/markdown` 等入口复用组件，通过 `design-system/lib/utils` 使用 `cn`。组件实现不依赖宿主目录、Tauri 或应用业务。

Tailwind 入口先导入 `tailwindcss`，再导入 `design-system/theme.css`；后者包含主题变量、通用样式及共享组件的源码扫描声明。应用继续扫描自己的页面源码，并维护业务专属样式。这个包在构建时复用，应用通过现有沙箱打包流程运行；Chat 仍通过 `@mewvis/plugin-sdk/chat/react` 使用。

组件说明、选型建议和 TSX 示例由 `design-system/catalog` 提供。`getComponentCatalog()` 返回分类、小节、导出成员和示例列表，`example` 保留默认用法。用 `searchSamples` 按名称或任务查找组件，用 `matchingExample` 取得匹配场景。界面组件按用途分目录导入。

在 `design-system/components` 中，`ui/` 存放基础部件，`layout/` 提供集合管理、分组设置、主从编辑和详情所需的布局，`collection/` 提供筛选工具栏、数据表格、选择列表、树形目录和虚拟列表。页头、搜索框和表单弹窗等独立控件沿用根目录入口。配套工具和交互逻辑分别放在 `lib/`、`hooks/`。包的子路径导出覆盖各级目录。具体分工见[组件与页面范例](../architecture/design-system.md#组件页面范例与业务边界)，可在[设计系统应用](builtins/design-system-lab.md#试用页面范例)复制用法。

`components.json` 和组件生成所需别名统一放在 `packages/design-system`，后续组件生成从该目录执行。`pnpm --filter design-system check` 检查整个共享包，包括当前尚无调用方的组件。宿主的原生窗口拖动组件属于 `workbench/shell/layout`，不进入通用组件包。
