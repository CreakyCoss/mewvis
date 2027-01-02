# 插件包开发与管理

插件项目统一使用 [plugin.config.ts](../apps/development.md)。下面以向宿主提供命令和界面插槽的插件为例。

## 创建与构建

从仓库根目录运行以下命令可以创建一个插件项目。

```sh
pnpm run plugin create /absolute/path/my-feature --template data --name @example/my-feature --local
cd /absolute/path/my-feature
pnpm install
```

模板带独立页面。如果只需要命令，请移除配置中的 `app`，在 `plugin/agent.ts` 中通过 `@mewvis/plugin-sdk/agent` 导出 `defineExtension(...)`，再声明下面的 `contributes`。需要宿主界面插槽时增加 `plugin/ui.ts`。页面与两类模块可以共存。

在插件目录执行 `pnpm check` 和 `pnpm build`。统一安装包位于 `dist/mewvis`，包含对应的模块入口、运行时清单和可选的独立页面。构建只应在受信任的工程中执行。

## 包清单

在 `plugin.config.ts` 中声明。

```ts
import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "统计助手",
  category: "extension",
  permissions: [],
  contributes: {
    "schemaVersion": 2,
    "id": "example.feature",
    "apiVersion": 1,
    "modules": {
      "agent": {
        "entry": "./index.js",
        "capabilities": ["commands", "session.state"]
      }
    },
    "configuration": {
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": ["limit"],
        "properties": { "limit": { "type": "integer", "minimum": 1 } }
      },
      "defaults": { "limit": 100 }
    }
  }
});
```

`contributes.modules` 内的 `entry` 是模块构建后的相对路径。仅接受包内的 `.js` 或 `.mjs` 文件，构建工具分别从 `plugin/agent.ts` 和 `plugin/ui.ts` 编译模块。顶层 `entry` 则直接指定 Node 注册源码。

清单只接受 v2 的模块化结构，`entry` 与 `capabilities` 必须放在对应模块内。`modules.agent` 使用以下 API v1 能力声明；注册函数和状态 API 会检查它们：

| 能力                                              | 对应 SDK                                                                      |
| ------------------------------------------------- | ----------------------------------------------------------------------------- |
| `tools`                                           | `ctx.registerTool`                                                            |
| `skills`                                          | `ctx.registerSkill`，当前为内联技能                                           |
| `commands`                                        | `ctx.registerCommand`                                                         |
| `session.state`                                   | `ctx.session.get/set/delete`                                                  |
| `events.run`                                      | `ctx.on("run_started" / "run_finished", handler)`                             |
| `events.tool`                                     | `ctx.on("tool_started" / "tool_finished", handler)`                           |
| `events.turn`                                     | `ctx.on("turn_started" / "turn_finished", handler)`                           |
| `events.message`                                  | `ctx.on("message_started" / "message_updated" / "message_finished", handler)` |
| `events.session`                                  | `ctx.on("session_compact_finished", handler)`，当前只包含压缩结果             |
| `middleware.input` / `middleware.system_prompt`   | `ctx.use("input" / "system_prompt", handler)`                                 |
| `middleware.context`                              | `ctx.use("context", handler)`                                                 |
| `middleware.tool_call` / `middleware.tool_result` | `ctx.use("tool_call" / "tool_result", handler)`                               |
| `middleware.session_compact`                      | `ctx.use("session_compact", handler)`，只允许 continue / block                |

这些是必需能力，不支持的声明会报错。宿主配置与 `configuration.defaults` 按顶层键合并，再用 schema 校验，不做字符串到数值的隐式转换，也不做嵌套深度合并。插件读取 `ctx.config` 的只读快照；未声明 schema 的包只能接收空配置。

中间件的返回值、顺序、阻断和错误语义见[插件中间件](middleware.md)。观察器只观察，改写输入或结果必须注册中间件并声明对应能力。消息快照、流式更新、回合身份与取消语义见[消息与回合观察事件](events.md)。

构建工具把 SDK 贡献声明转换为安装包的 `mewvis.contributes`，宿主读取其中的 `protocolVersion` 和模块入口。

## UI 模块与会话插槽

插件可只实现 `modules.ui`，也可同时声明 `agent` 与 `ui`。至少提供一个模块，不同模块不能共用入口文件。登记时校验全部入口，运行时只检查目标模块的入口文件；缺失 UI 产物不会阻断 Agent 入口加载。当前只支持这两个可执行模块；`modules.host`、任意扩展域、导航和完整页面插槽尚未开放。宿主服务需求通过清单顶层 `host.required/optional` 声明，未知能力会拒绝加载。

```json
{
  "schemaVersion": 2,
  "id": "example.session-info",
  "apiVersion": 1,
  "host": { "required": ["session.read"] },
  "modules": {
    "ui": {
      "entry": "./ui.js",
      "contributions": [
        {
          "id": "overview",
          "type": "sidebar",
          "slot": "session.sidebar",
          "title": "会话信息",
          "icon": "info",
          "view": { "id": "overview" }
        }
      ]
    }
  }
}
```

将上面的对象写入 `plugin.config.ts` 的 `contributes`。在 `plugin/ui.ts` 中使用浏览器 SDK。

```ts
import { defineUIExtension } from "@mewvis/plugin-sdk/ui";

export default defineUIExtension({
  id: "example.session-info",
  apiVersion: 1,
  mount(root, ctx) {
    const button = document.createElement("button");
    button.textContent = "查看最近消息";
    const read = async () => {
      try {
        const snapshot = await ctx.host.session.read();
        if (!ctx.signal.aborted)
          button.textContent = snapshot.messages.at(-1)?.text ?? "当前会话没有消息";
      } catch (error) {
        if (!ctx.signal.aborted) button.textContent = String(error);
      }
    };
    button.addEventListener("click", read);
    root.append(button);
    return () => button.removeEventListener("click", read);
  },
});
```

插槽定义由 `@mewvis/plugin-sdk/ui` 提供，不在桌面页面内定义。当前常用位置如下：

| 插槽 key | 类型 | 贡献内容 | 当前桌面状态 |
| --- | --- | --- | --- |
| `plugin.settings` | `settings` | 标题和视图引用 | 插件管理页 |
| `session.sidebar` | `sidebar` | 标题、图标和视图引用 | 聊天侧栏 |
| `session.composer-status` | `status` | 标题；运行状态由宿主提供 | 聊天输入区上方 |
| `session.composer-actions` / `session.header-actions` | `action` | 标题、图标和 `{ kind: "dialog", id }` 触发器 | 聊天输入区 / 会话顶部 |
| `plugin.dialog` / `session.dialog` | `dialog` | 标题、尺寸和视图引用 | 应用根部按需打开 |
| `session.status` | `text` | 文本、可选 tone | 已适配，页面尚未挂载 |

可安装插件的视图使用 `ui.entry` 和隔离的 iframe。`ui.native` 仅供随宿主编译的[内置侧栏](../architecture/extensibility.md#会话原生侧栏)使用，外部包声明该字段会被拒绝。内置侧栏可通过 `ui.workspace.actions` 配合 `plugin/workspace.ts` 提供私有操作，通过 `ui.workspace.fileDecorations` 配合 `plugin/ui.tsx` 返回文件标记。操作和标记均随插件停用。

作者代码可通过共享定义创建贡献，避免重复输入插槽 key/type：

```ts
import {
  defineUIContribution,
  uiSlotDefinitions,
} from "@mewvis/plugin-sdk/ui";
const contribution = defineUIContribution(uiSlotDefinitions.sessionSidebar, {
  id: "overview",
  title: "会话信息",
  icon: "info",
  view: { id: "overview" },
});
```

结果可序列化到清单的 `modules.ui.contributions`；静态 JSON 仍须填写协议 key/type，并由 Schema 校验。可用图标为 `chart`、`files`、`git-branch`、`activity`、`puzzle`、`info`、`sparkles`，不接受任意 HTML 或 React 组件。`view.id` 传入 UI 模块的 mount 上下文，由插件选择对应视图。会话操作入口的 `trigger.id` 必须指向同插件声明的 `session.dialog` 贡献。

清单字段统一使用 `contributions`，不接受旧 `panels`。同一 UI 模块内贡献 ID 必须唯一，贡献的 `slot` 与 `type` 必须匹配协议。当前文本为静态纯文本，不解释 HTML；动态数据看板使用侧栏 UI 入口和已有数据接口。

纯文本模块无需 `plugin/ui.ts` 或 `entry`，也可以单独构建和安装：

```json
"ui": {
  "contributions": [
    { "id": "status", "slot": "session.status", "type": "text", "text": "插件已启用", "tone": "info" }
  ]
}
```

安装并不保证展示：页面决定是否挂载 `SidebarSlot`、`TextSlot` 或通用 `ExtensionSlot`，以及 render 是否返回内容。Slot 按类型提供可靠参数，页面控制布局；同一贡献可以在多处以不同样式显示。宿主通过 `useExtensionSlotStatus` 查看挂载数量，插件 iframe 当前没有这个诊断接口。侧栏贡献需要 UI `entry`，其作者接口仍使用 `defineUIExtension`。页面渲染示例见[SDK 页面挂载](sdk.md#定义与页面挂载)。

每个沙箱面板在打开时创建独立 UI 实例，`ctx.contributionId` 标识贡献，`ctx.viewId` 标识清单引用的具体视图，`ctx.config` 是只读配置快照。宿主提供样式变量，插件负责面板内容；切换或关闭面板会销毁 iframe 与数据租约。进程或页面直接销毁时不保证清理回调完成，不要依赖它持久化数据。

UI 在 `sandbox="allow-scripts"` 的独立源 iframe 中执行，通过 MessageChannel 请求服务，不能直接访问宿主 DOM、认证信息或通用命令接口。当前仅支持不超过 1 MiB 的自包含浏览器 ESM，没有静态资源目录或任意网络请求接口；Node 内置依赖会在构建时被拒绝。这是 UI 隔离，不是 Agent Worker 的 OS 进程沙箱；只安装信任的可执行插件。

`session.read` 绑定当前面板的会话，插件不能传入工作区路径或其他会话 ID。返回稳定 DTO：共享的用户/助手消息（id、role、text、timestamp）和关联运行（id、status、startedAt、endedAt）。不返回私有消息、系统提示词、原始 metadata 或账本路径。最多返回最近 1000 条消息和 1000 条运行，单条文本最多 8000 字符；发生截断时 `truncated` 为 true。未声明该能力的 UI 仍可展示静态内容，但读取被拒绝。

原生插件 `session-ledger` 通过 `ctx.services` 使用独立的 `session.ledger.read` 能力查看运行链路、指令、上下文和工具记录，通过可选的 `session.summarize` 获取一次性运行摘要。会话顶部的「运行链路」入口打开大尺寸弹窗，左侧以单行标题选择运行记录，右侧按消息、指令、上下文、工具、思考和运行摘要分类展示详情；窄屏通过下拉列表切换运行。消息直接按顺序平铺展示，运行摘要仅在「运行摘要」分类内生成，不再提供额外的会话摘要入口或右侧链路面板。摘要不会写回会话、触发压缩或进入后续上下文；需要宿主配置可用模型。能力缺失、错误与取消约定见[宿主服务协议与适配](host-services.md)。

## 本地登记与启停

在插件管理页选择已构建的 `dist/mewvis` 目录。宿主校验包名、协议、权限和入口，复制到应用数据目录下的 `package/`。重复安装会被拒绝，移除只清理安装包及登记，不删除应用业务数据。

插件启停以整个包为单位。停用时关闭关联的运行实例，撤销服务连接。需要可编辑参数的模块通过 `contributes.configuration` 声明默认值与 JSON Schema。

## 桌面使用

1. 正常启动桌面开发项目或构建桌面包；构建链会同时构建内置插件。
2. 打开左侧导航「应用」下方的「插件」，可以直接看到「角色协作」「智能判断」「会话链路」和「Git 版本管理」。内置插件可以启停，提供配置声明的插件可以调整设置。内置插件不能移除。其他插件通过「添加插件」选择已构建的包目录登记。
3. 插件的启停和配置统一在插件管理页完成。提供 UI 贡献的插件会在已挂载的插槽中展示，例如会话顶部的「运行链路」。

插件页和应用页共用 `list_plugins` 和同一个目录状态。`package.json` 的 `name` 是管理操作的唯一标识。`contributes.id` 只标识命令和视图所属模块。插件的分类用于展示和筛选，已启用且提供独立页面的插件会出现在应用库中。一个包可同时提供页面、命令和界面插槽，所有模块随包一起启停。

宿主从构建索引发现内置包，按包名把本地安装记录、启停状态和配置保存到产品数据目录下的 `plugins.json`。内置包的实际路径由当前安装位置确定。单独复制文件夹不会完成登记，请通过「添加插件」安装。纯页面和纯界面扩展无需提供空的 Node 入口。

## 宿主 SDK 接入

`createAgentRuntime` 可接受两种包来源：

```js
const runtime = createAgentRuntime({
  pluginSettingsPath: "/absolute/path/plugins.json",
  bundledPluginsPath: "/absolute/path/runtime/apps", // 可选
});
```

或直接由宿主传入包：

```js
const runtime = createAgentRuntime({
  extensionPackages: [
    {
      path: "/absolute/path/my-feature/dist/mewvis",
      enabled: true,
      config: { limit: 20 },
      commandRisks: { run: "low" },
    },
  ],
});
```

插件可在 `ctx.registerTool` 和 `ctx.registerCommand` 的定义中直接声明 `risk: "low" | "medium" | "high"`，按入口的最高操作风险填写；新建模板的问候命令声明为 `low`。SDK adapter 将声明传给宿主，注册时拒绝无效值，工具与命令目录保留声明。

`commandRisks` 和 `toolRisks` 是宿主审核后的覆盖配置，包清单不能设置它们；逐项优先使用宿主覆盖，再使用插件注册声明，两者均无则仍走未知副作用的审批流程。CLI 登记不会自动降低风险。`ask` 自动通过低风险，`auto` 自动通过低、中风险，`full` 自动通过全部已声明风险；运行权限继续由现有 `permissions` 与 `agentAccess` 控制，调用参数不能覆盖声明。

需要通过代码管理设置时，SDK 导出 `createPluginRegistry(settingsPath, { bundledPath })`，提供 `list/add/configure/remove/resolve`；第二个参数可省略。list 返回的 source 区分 bundled 与 local。`add` 和 `configure` 的配置也可包含宿主审核后的风险映射。

直接使用公共 SDK 时，在创建 runtime 时解析启用的包并快照配置；修改设置后应关闭旧 runtime、重新创建实例。桌面使用的 stdio CLI 由宿主设置 `MEWVIS_PLUGIN_SETTINGS_PATH` 和 `MEWVIS_BUNDLED_PLUGINS_PATH`，每次操作合并内置包、用户覆盖配置与外部登记，允许复用进程。同一会话的 Agent 和命令执行复用插件实例；新配置在下一操作替换实例，不修改执行中的快照。

包目录是开发用本地引用，文件变化不受哈希锁定。宿主会在下一操作检测入口 stat 变化并重建插件实例，不递归监视依赖；升级或重建应在停止使用后进行。插件的 `onActivate` 和 `own` 对应实例激活与释放，不能依赖每轮重新运行 setup。退出时调用 `runtime.shutdown()`；需要提前释放单个会话时调用 `runtime.extensions.releaseSession(target)`，它保留已提交状态。更完整的约定见[Pi 兼容基准与协议规格](pi-compatibility.md)。

原先 `extensions: [{ id, entry }]` 仍可用于内部测试和直接接入。包列表、设置文件和直接入口合并后出现重复 ID 会报错。新增产品插件优先使用完整包协议。桌面插件启用列表是产品级设置；尚未实现会话级覆盖配置。

## 验证

```sh
pnpm test:extensions
pnpm --filter @mewvis/server test:extensions
```

测试涵盖真实 CLI 构建与打包、清单和路径边界、设置并发与回滚，以及临时插件在真实 Pi SDK 和脚本 Mock 中的工具调用。Pi 使用本地 SSE 模型桩，无需模型账号。完整可运行宿主示例见[宿主插件最小闭环](../runtime/extensions.md)。

桌面后端闭环测试覆盖内置插件发现、UI 服务、启停与配置持久化。

原生 Agent 接入使用 SDK 的 `ExtensionAdapter<TNativePlugin>`，详见[原生插件适配](../runtime/extensions.md#原生插件适配)。闭环测试还验证工具事件映射和能力适配诊断。

### UI 插槽验证

运行 `pnpm --filter client test:extensions` 检查具体 Slot 的类型约束、通用入口的类型推导、数据筛选、按需渲染、不同布局及作用域、空状态和错误处理。使用桌面 Web 开发服务时，打开 `/scripts/extensions/fixtures/ui-slots.html` 可验证同一贡献在卡片与折叠布局中的独立状态、会话切换、停用和卸载清理；测试页位于 scripts 下，不进入生产路由。夹具启用 React StrictMode，挂载计数在重复 effect 检查后仍应保持正确。
