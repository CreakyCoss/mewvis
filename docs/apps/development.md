# Mewvis 应用工程

`@mewvis/plugin-dev` 管理 React 启动、开发预览、宿主工具与技能注册、类型检查和安装包构建。
应用业务使用 `@mewvis/plugin-sdk`，无需导入 desktop 源码或维护 Vite 配置、iframe、postMessage。

## 在当前仓库创建项目

以下流程使用当前仓库内的 SDK 和工具链。先在仓库根目录执行 `pnpm install` 和 `pnpm --filter client build:chat-ui`，然后：

```sh
pnpm run plugin create /absolute/path/my-application --name @example/my-application --local
cd /absolute/path/my-application
pnpm install
pnpm dev
```

`--local` 写入当前 SDK 和工具链的 link 依赖，适合本机开发。项目可以位于 Mewvis 仓库外。
发布工具包后可不传 `--local`，模板使用版本依赖；这里不假设 npm 上已经存在这些包。
创建命令不会覆盖已有目录，也不会自动安装依赖或启动服务。

内置应用可在 `apps/plugins/builtins/<应用目录>/` 保留模板生成的 `README.md`，并在应用目录或其 `docs/` 中维护专属文档。宿主与通用应用开发文档集中在根目录 `docs/`；应用自有文档不要求迁移或登记到 `docs/SUMMARY.md`，详见[文档维护](../guide/documentation.md)。

```text
my-application/
├── AGENTS.md             # 开发入口和项目约定
├── docs/mewvis/
│   ├── sdk.md            # SDK 接入和权限
│   └── ui.md             # 组件选择、主题和交互
├── package.json          # 身份、版本、依赖和命令
├── plugin.config.ts      # 插件分类、权限、页面、贡献与服务依赖
├── tsconfig.json
├── main/
│   ├── App.tsx           # 有独立页面时的默认入口
│   ├── styles.css
│   └── server/           # 可选的 Node 业务逻辑
└── plugin/               # 按需增加注册与声明文件
    ├── index.ts          # SDK 注册入口
    ├── services.ts       # 对外服务契约
    ├── tools.ts          # 工具数组
    └── skills.ts         # 技能数组
```

只做页面时声明 `app: {}` 即可。后台插件省略 `app`。独立工具和技能可以用顶层 `tools`、`skills` 直接声明。需要自行注册时改用 `entry`，对外服务通过 `services` 声明。需要贡献 Agent 命令或宿主界面时在 `contributes.modules` 中指定模块。
构建时从 `plugin.config.ts` 生成安装清单，`package.json` 只维护身份、版本、依赖和脚本。

## 应用开发规范

通用规范统一维护在 `packages/plugin/dev/authoring/`。宿主创建项目和 CLI 的 `data`、`chat`、`react`、`tools` 模板都会生成上面三份文档。外部开发助手从项目根目录的 `AGENTS.md` 开始，按需阅读 `docs/mewvis/sdk.md` 和 `docs/mewvis/ui.md`，无需安装额外的 Skill。具体接口从当前版本的 `@mewvis/plugin-sdk` 类型声明查阅，组件用法和示例从 `design-system/catalog` 查阅。

这些文件是创建时的副本，可以直接补充项目约定。升级工具、打开已有项目或回退应用版本都不会替换或补齐它们。宿主开发助手自带构建时的通用规范，会将项目中有改动的规范作为本次开发的参考资料。请勿在规范中记录密钥等敏感内容。

内置应用通过 `apps/plugins/builtins/AGENTS.md` 引用同一套源文件。内置应用目录下只需记录该应用独有的业务约定。

## 本地应用模板

宿主编辑器和 `app:create` 共用 `packages/plugin/dev/templates/` 下的模板。命令行开发时可从仓库根目录执行以下任一命令。

```sh
pnpm run plugin create /absolute/path/my-tasks --name @example/my-tasks --template data --local
pnpm run plugin create /absolute/path/my-chat --name @example/my-chat --template chat --local
```

| 模板 | 示例与入口 | 初始权限 |
| --- | --- | --- |
| `data` | 待办清单，`main/repository.ts` 通过 SDK 的 `storage` 读写应用数据 | `application-data` |
| `chat` | 对话助手，`main/session.ts` 管理工作区和会话，`main/App.tsx` 挂载 SDK 的 `Chat` | `chat`、`application-workspaces` |

两个模板均从 `main/App.tsx` 默认导出页面，使用 `main/styles.css` 引入设计系统主题。均未预授予 Agent 文件、网络和进程访问权限。项目名、版本和简介放在 `package.json`，展示名称、图标、封面、权限和页面设置放在 `plugin.config.ts`。

在宿主中创建或打开项目无需安装依赖。编辑器只解析静态 `export default defineConfig({ ... })`，使用内置的 React、设计系统组件与浏览器 SDK 编译页面。工具可编辑上述三份开发规范、根目录的工程配置、README 和 `.gitignore`，以及 `main/`、`test/` 中的源码。其他 `docs/` 文件由项目自行管理。自定义样式写在 CSS 中，离线预览不执行项目脚本或 PostCSS 配置，也不按页面源码生成新的 Tailwind 工具类。

需要本地命令行开发时，建议先使用上面的 `--local` 命令创建工程，再从宿主选择该目录。这样项目会链接当前仓库的 SDK、工具链和设计系统。进入项目执行 `pnpm install`、`pnpm check` 和 `pnpm build` 可以完成类型检查和安装包构建。包含额外 npm 依赖、自定义构建插件、Agent 或界面扩展的项目使用这条开发路径。离线编辑器支持本地 JS、TS 后台模块，预览阶段不会执行。编辑器预览的语法和依赖检查不能代替完整类型检查。

## 全屏应用

所有自带界面的应用默认全屏打开，无需单独声明。应用会收起宿主侧栏，占满窗口工作区；顶部保留全屏切换和返回应用列表的入口。macOS 复用窗口拖动区；Windows/Linux 和 Web 在未设置公共顶栏时使用右上角悬浮按钮，不为这些操作额外留出一行。需要默认保留宿主导航栏时，在 `plugin.config.ts` 中显式声明普通布局：

```ts
import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "我的应用",
  permissions: [],
  app: { layout: "workspace" },
});
```

`app.layout` 可省略或设为 `"fullscreen"`，均使用全屏布局；`"workspace"` 使用普通布局。应用也可以继续使用公共顶栏接口。切换全屏不会重新加载应用，离开应用或声明失效后自动恢复宿主导航。这里的全屏是应用布局，不切换操作系统或浏览器的全屏状态。

工具链将显式声明写入安装包的 `mewvis.ui.layout`，未声明布局的已有应用也默认全屏，内置与外部应用行为一致。独立开发预览不包含宿主导航，布局切换需在 Mewvis 宿主中验证。

### 沉浸式顶栏

应用可以显式配置 `app: { layout: "fullscreen", immersive: true }`，让背景延伸至透明宿主顶栏下方。`layout` 可省略；`immersive` 默认 `false`，已有应用保持原布局。`layout: "workspace"` 时不启用沉浸式；退出应用全屏后恢复常规布局，重新进入时恢复沉浸式，两次切换均不重载应用。Windows/Linux 保留系统原生标题栏。

开启后，应用负责避让顶栏。宿主在沙箱根元素同步 `--mewvis-safe-area-top`、`--mewvis-safe-area-right`、`--mewvis-safe-area-bottom`、`--mewvis-safe-area-left`（px），可以让背景铺满，只为内容增加内边距：

```css
.app-content {
  padding-top: var(--mewvis-safe-area-top, 0px);
}
```

沉浸式下顶部安全区高 40 px；左、右值表示该顶部区域内的窗口按钮预留宽度，无需给整个页面添加水平内边距。macOS 左侧预留 80 px，右侧操作预留 88 px。普通布局下四个值均为 0。SDK 的 `getApplicationHost().getHost()?.viewport` 提供相同信息，以及当前 `fullscreen` / `immersive` 状态；首次读取可监听 `mewvis:ready`，后续切换监听 `mewvis:viewport`（`event.detail` 为最新 viewport）。旧宿主和独立预览可能不提供 viewport，CSS 使用 `0px` 回退。

在 `apps/client` 运行 `pnpm test:app-host:layout:browser` 可验证声明生效、切换时保留应用状态，以及离开应用或声明失效后的导航恢复；浏览器运行时路径可通过 `MEWVIS_PLAYWRIGHT_MODULE` 指定。

## 应用图标和封面

应用在自己的 `assets/` 目录维护图标和画廊封面，并在 `plugin.config.ts` 中声明相对路径。

```ts
import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "我的应用",
  app: {
    icon: "./assets/icon.png",
    cover: "./assets/cover.svg",
  },
  permissions: [],
});
```

两个字段均可省略。图片支持 SVG、PNG、WebP 和 JPEG。路径必须以 `./` 开头，指向应用目录内的文件。远程 URL 和包外路径无效。

| 字段 | 用途 | 建议比例 | 文件上限 |
| --- | --- | --- | --- |
| `icon` | 首页、应用库和详情中的图标 | 1∶1 | 256 KiB |
| `cover` | 画廊卡片的封面 | 15∶8 | 1 MiB |

工具链校验图片、将它们复制到安装包并生成 `package.json` 中的 `mewvis.icon` 和 `mewvis.cover`，无需重复加入 `app.assets`。直接维护清单的应用可自行填写这两个字段。

宿主按需读取图片，网格视图只请求图标。封面缺失或加载失败时，画廊使用应用图标占位。图标不可用时显示通用占位符。应用包本身负责维护图片，宿主无需按应用 ID 注册资源。

## 页面与宿主工具

```tsx
import { getApplicationHost } from "@mewvis/plugin-sdk/browser";
import { Chat } from "@mewvis/plugin-sdk/chat/react";
import type { TextInspection } from "./contracts";

const result = await getApplicationHost().executeTool<TextInspection>(
  "example_my_application_inspect_text",
  { text: "Hello Mewvis 👋" },
);
```

调用返回 `{ value, content, meta }`。类型参数描述调用者预期，运行时仍由宿主检查输入、输出和工具归属。
`getHost()` 返回安全的应用元数据和主题，`openExternal()` 请求宿主打开外部链接。

页面可从 `@mewvis/plugin-sdk/browser` 导入 `appearance`。通过 `appearance.get()` 获取当前模式与公共主题变量，宿主尚未就绪时返回 `null`。`appearance.subscribe(listener)` 在就绪时提供当前快照，随后推送变化，返回取消订阅函数。声明 `appearance.read` 的内置页面还可以读取已应用的明暗配置 `applied` 和系统模式 `systemMode`。独立开发、项目实例和安装包应使用 `theme`、`themeTokens`。页面不能通过这个接口更改宿主外观。

工具通过 SDK `defineTool` 声明输入 parameters、输出 schema/render 和 execute；工具链自动生成 Cordis 注册入口。
默认示例使用 Node crypto，实际计算字符数、UTF-8 字节数和 SHA-256，并提供空文本错误演示。

聊天仍通过 `getApplicationChatClient()` 创建、列出和打开会话，然后传给 `<Chat session={session} />`。
SDK 提供完整的发送、停止、能力选择、流式事件、保存和多视图绑定，应用不实现第二套执行流程。
业务层决定何时创建和关闭会话，React 卸载只取消观察。

## Agent 访问范围

`plugin.config.ts` 的 `agentAccess` 与 `permissions` 同级，打包后原样写入
`package.json` 的 `mewvis.agentAccess`。`defineConfig` 直接使用协议生成的
`AgentAccess` 类型；打包检查、后端解析使用同一份协议 schema。

`permissions: ["chat"]` 开放对话入口，不隐含文件、网络和进程权限。

使用应用工作区还需声明 `application-workspaces`，通过 `getApplicationDataClient().workspaces.list/create/get` 获取自己的登记目录。模板已使用这个入口；Chat 不再提供 `listWorkspaces()`，也不能访问宿主默认工作区。通用业务持久化另需 `application-data`。这些 SDK 权限检查不会替代目录分配后的标准沙箱和执行权限档位。
`agentAccess` 省略的能力一律不允许；`filesystem.read`、`filesystem.write`
和 `network.hosts` 可显式填 `"all"`，表示仍按宿主策略限制，不额外缩小该项范围。
写入包括创建、修改和删除，编辑现有文件通常还需要读取权限。

路径使用 `{ base, path? }`，`base` 支持 `workspace`、`home`、`temp`。
`path` 只能是基础目录内的相对路径，不接受绝对路径、`..` 或 glob；后端还会检查
符号链接不能逃出基础目录。域名支持精确名称或 `*.example.com`，不接受完整 URL。

宿主在每次请求时从已启用应用的清单注入范围，应用调用接口只选择 `ask / auto / full`，
不能提供或覆盖 `agentAccess`。三档、单次审批和子 Agent 都不能扩大声明范围。
不需要再声明 `workspace-files` 才能使用聊天；这个旧的宿主能力不会转换成 Agent 文件授权。
应用业务文件使用已登记的工作区；宿主管理的配置和数据库通过 SDK 访问，不作为文件权限目录提供。
已声明的应用技能由宿主提供内容，
不会为了读取技能临时文件而扩大业务文件的权限。

此声明限制 Agent 的工具执行。执行程序仍需宿主配置中的系统设备、临时写入目录、
系统运行库和宿主选定的程序/应用资源；这些是执行基础设施，不会授予读取其他用户目录的权限。
当前实现需要开启执行沙箱；关闭审批不影响范围限制。Windows 的有限读取白名单尚未支持，
会明确拒绝启动，不回退到无限制执行。原生应用自身仍是受信任的 Node.js 代码，声明不替代其进程隔离。

## 应用技能

```ts
// plugin.config.ts
import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "文本助手",
  permissions: ["chat"],
  agentAccess: {
    filesystem: {
      read: [{ base: "workspace" }],
      write: [{ base: "workspace", path: "output" }],
    },
    network: { hosts: ["api.example.com"] },
    process: { execute: false },
  },
  tools: "./plugin/tools.ts",
  skills: "./plugin/skills.ts",
});
```

```ts
// plugin/skills.ts
import { defineSkill } from "@mewvis/plugin-sdk";

export default [
  defineSkill({
    name: "example-my-application-text-inspection",
    description: "分析文本长度、UTF-8 编码和 SHA-256。",
    content: [
      "用户要求分析文本时，保留原文中的空格与 emoji。",
      "调用 example_my_application_inspect_text，把原文传入 text。",
      "按工具结果报告字符数、UTF-8 字节数和 SHA-256，不要编造结果。",
    ].join("\n"),
  }),
];
```

工具链自动生成 `ctx.skills.register()`，补齐宿主需要的默认 `source: "bundled"`，并把技能定义打包进宿主入口。检查会验证技能数组、非空字段、名称格式和重名。技能名称使用小写字母、数字与单个连字符，例如 `example-my-application-text-inspection`。React 不导入这个文件。
工具提供可执行动作，技能提供模型使用工具的步骤和规则。注册技能不会授予它使用工具的权限。应用 Chat 可以省略 `allowedToolNames`，由宿主按应用声明与已有授权选择工具。显式传入时，它只能进一步缩小本场景使用的工具集合。

### 应用内部工具

「应用库 → 详情与权限」只读展示权限、Agent 访问范围、对外能力与应用内部工具。内部工具供应用使用，默认不对其他应用或工作区对话提供。工具须声明 `risk`，仍受任务审批、`agentAccess` 与沙箱约束。宿主保留旧版在应用设置中保存的工具限制，空名单仍会禁止所有工具。

Agent 调用内部工具时，`scope` 默认是 `"workspace"`。工具参数应包含 `workspaceId`，宿主会校验它属于当前应用，且目录与当前会话一致。无需工作区的工具可以显式声明 `scope: "global"`，例如查阅内置组件说明。作用域从当前进程注册的工具中读取，调用参数无法更改它。两种作用域都需要通过会话工具名单和风险审批。应用页面直接调用工具仍按页面的授权和参数校验执行。

### 声明对外能力

在 `plugin.config.ts` 中按需设置 `references: "./plugin/references.ts"`。使用 [SDK 的引用声明](../../packages/plugin/sdk/references.d.ts)定义工作区对话的入口、检索关键词、可用方法和资源选择层级。`/RSS` 与 `/订阅源` 见 [RSS 声明](../../apps/plugins/builtins/rss-reader/plugin/references.ts)。仅提供服务的插件不需要声明对话入口。

在 `plugin.config.ts` 中设置 `entry` 和 `services`。前者指向 SDK 入口，后者指向从 `@mewvis/plugin-sdk/services` 引入并默认导出 `defineServices([...])` 的模块。每项声明使用稳定的 `service`、`major`、`method` 和 `name`，并提供名称、说明、风险、参数和结果 JSON Schema。`audience` 中的 `host-chat` 表示可被工作区对话引用，`application` 表示允许其他应用申请绑定。两者可共用同一个方法。不提供的能力无需声明。`defaultEnabled` 只控制应用整体。

当前只读服务需声明 `application-data`，在 SDK 入口通过 `provideStorageReaders` 注册对应实现。CLI 构建时检查每个声明都有唯一实现。宿主根据已启用内置插件和用户审核过的本地包解析提供者。其他应用还需显式声明依赖并获得指定资源的访问权。详见 [RSS 声明](../../apps/plugins/builtins/rss-reader/plugin/services.ts)与[注册实现](../../apps/plugins/builtins/rss-reader/plugin/reader.js)。

### 查询应用可用工具

声明了 `chat` 权限的应用可以通过只读 SDK 查询实际可用的工具。

```ts
import { getApplicationToolClient } from "@mewvis/plugin-sdk/tools";

const tools = await getApplicationToolClient().list();
// [{ name, label, description, source: "host" | "application", enabled }]
const allowedToolNames = tools
  .filter((tool) => tool.enabled)
  .map((tool) => tool.name);
```

Node 应用确认 `context.chat` 可用后，使用 `createApplicationToolClient(context.chat)`；没有聊天连接的环境会明确报错。开发预览提供本应用的模拟工具目录。

调试台省略场景白名单，由宿主每轮计算「当前可用工具 ∩ 历史权限限制 ∩ 场景请求工具」，省略场景名单视为不进一步限制。已有会话和恢复的历史会话也会重新检查；授权读取失败时不发起执行，不使用旧授权回退。名单中已下架或未注册的工具不进入提交的工具集合，也不阻止聊天。宿主不维护技能名称与工具依赖的对应表，不因技能缺少工具提前拒绝聊天。

这里的交集是宿主提交的工具名单。Agent 运行时还会为内置技能自动补充依赖工具，因此实际工具集合可能更大；文件、网络与进程范围仍由 `agentAccess` 和执行沙箱限制。

UI 的 `executeTool` 只能调用本应用工具，并检查历史工具限制。文件、网络与进程访问仍受权限声明、执行沙箱和审批约束。

默认模板包含完整的文本分析技能和对应工具。安装并启用应用后新建对话，发送页面给出的技能示例请求。现有 Pi 接入会加载应用技能，并按需向模型提供内容；它与技能页维护的可选文件技能目录不同，目前不在 Chat 的技能选择菜单中单独显示。 没有 `read` 工具的会话由宿主把已解析且允许模型使用的应用技能内容加入本轮模型上下文；有 `read` 时继续使用 Pi 原有的按需加载机制，不额外授予文件权限。

`pnpm dev` 从 Node Worker 读取实际技能定义，预览顶部可展开“应用技能定义”。这用于核对名称和内容，不模拟模型遵循技能；模型执行效果需在 Mewvis 中验证。

## 开发与构建

- `pnpm dev`：只监听本机 `127.0.0.1:5173`，端口被占用时退出，不替换已有服务。可传 `--port 5174`。
- `pnpm check`：检查配置和 TypeScript，分别检查浏览器与 Node 类型环境，并禁止页面导入注册代码和服务端实现。
- `pnpm build`：先检查，再生成 `dist/mewvis`，包含宿主 JS、沙箱 UI JS/CSS 和安装清单。不会自动安装、启用或发布。

开发页面自动提供 React Refresh、主题切换和内存聊天宿主。聊天核心与 UI 来自 Mewvis 的同一份实现，仅模型和存储使用测试适配。页面上会标明“内存聊天预览”，刷新清空记录，不调用真实模型、不访问真实工作区。

宿主工具在开发服务的 Node Worker 内执行原始业务代码。页面通过带开发连接令牌的本机接口调用，校验工具归属、输入和输出；最多四个并发请求，超时释放 Worker，下一次请求可以恢复。修改 host 模块会清理旧 Worker 并刷新预览、工具目录和技能定义；修改共享 TS/JS 业务模块会让下次调用加载新代码。React 页面和样式使用热更新。修改 plugin.config.ts 后需要手动重启应用开发命令。

开发宿主只加载这里声明的工具与技能数组，不模拟完整 Cordis settings/services 生命周期，也不提供生产权限隔离。真实模型、文件权限和安装沙箱应在 Mewvis 中验证。

CSS 可以直接 import；图片和字体使用模块导入或 CSS 相对引用，打包为 data URL 以符合沙箱 CSP。不要依赖 `/public/...` 地址或浏览器直接访问网络、Node、Tauri。前端可使用普通 React 库，但产物仍受宿主 8 MiB JS / 2 MiB CSS 限制。

不使用聊天的 React UI 自带 React；聊天应用使用宿主共享 React/Chat，避免重复组件运行时。
工具和技能模板可通过 `pnpm run plugin create <directory> --template tools --local` 创建。

## 工具链维护

`src/` 和 `templates/` 是工具链源码；`dist/chat-ui.js`、`dist/chat-ui.css`、`dist/chat-host.js` 由 `pnpm --filter client build:chat-ui` 生成并随工具包分发。应用安装后无需 desktop 源码。发布前先构建这些运行时，再打包 SDK、chat-contracts 和 app-dev；此流程不自动发布到 npm。

`pnpm --filter client test:app-dev` 验证仓库外项目安装构建、Node 工具、技能注册与热更新、参数与输出校验、超时恢复、跨环境导入限制、无监听端口的 Vite 转换，以及使用真实 Chat 核心的内存会话。

### 原模块的样式与路径适配

开发预览与生产打包都支持 `tsconfig.json` 的精确别名和 `/*` 后缀别名。应用可提供 `postcss.config.mjs`，默认导出 `{ plugins: [...] }`；生产构建和 Vite 预览使用同一配置，插件及 `postcss` 由应用声明依赖。例如故事应用保留原 Tailwind 样式表，通过 `@tailwindcss/postcss` 编译，图片和字体继续内联。

独立预览的虚拟工作区不能代替真实文件系统。依赖项目文件和数据迁移的完整流程，应在隔离数据目录的 Mewvis 宿主中验证。
