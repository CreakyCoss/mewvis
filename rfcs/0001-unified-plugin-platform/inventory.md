# 现状、调用链与模块归属

> 这是统一插件平台的早期设计记录。当前实现与工程约定见[扩展架构](../../docs/architecture/extensibility.md)和[开发指南](../../docs/apps/development.md)。以下阶段安排与旧目录描述保留供追溯。

[返回 P0 总览](README.md) · [目标契约](contracts.md)

基线 `60a704a6c`。前两节记录当前代码，后两节最后一列是迁移建议。盘点单位是具备独立职责的功能、进程和已登记的包。

## 现有两条加载路径

| 环节 | 应用 Application | 宿主插件 Extension |
| --- | --- | --- |
| 包来源 | [应用登记表](../../apps/plugins/registry.json) 12 项，另有本地安装、DSH 兼容来源和项目运行实例 | [插件登记表](../../apps/plugins/builtins/registry.json) 3 项，另有本地登记包 |
| 开发与构建 | [app-dev](../../packages/plugin/dev/src/project.mjs) 从 `plugin.config.ts` 推导入口，也支持已有的 `mewvis.app` 包。[内置构建](../../apps/plugins/scripts/build.mjs)产出应用目录 | [extension-dev](../../packages/plugin/dev) 将 `mewvis.extension` 源清单和 SDK 入口映射为原生 `mewvis.plugin`，也支持原生包。[内置构建](../../apps/agent-runtime/scripts/build-builtin-extensions.mjs)单独执行 |
| 发现与状态 | [Packages](../../apps/server/src/modules/applications/packages.ts) 按完整应用 ID 查找，`apps/registry.json` 保存启用选择。应用数据、设置与包版本分开 | [Extensions](../../apps/server/src/modules/extensions/service.ts) 通过[包管理器](../../packages/plugin/host/management/index.mjs)管理路径、`extensions.json`、配置及启用状态 |
| 业务与生命周期 | [Application Host](../../packages/plugin/runtime/src/service.ts) 加载已启用应用。原生入口及 DSH 兼容入口由适配器交给 Cordis。页面可缺省 | [ExtensionRuntime](../../apps/agent-runtime/src/extensions/index.ts) 管理 Agent 插件的执行操作、会话实例和状态。视图由客户端与 Server 管理 |
| 界面 | [应用沙箱](../../apps/client/src/workbench/pages/applications/run/application-frame.tsx)绑定应用身份。工作台可直接使用受信任的内置项目服务 | [插槽定义](../../packages/plugin/host/ui/protocol/contracts.js)包括设置、侧栏、输入区、状态、操作和弹窗。[视图租约](../../packages/plugin/host/ui/server/views.ts)绑定实例及可用服务 |
| 工具与技能 | 应用上下文注册，Server 按会话归属选择应用资源，工具策略进一步收窄可用工具 | [注册器](../../packages/plugin/host/agent/registration/host.ts)接受工具、命令、技能、事件和中间件。具体 Agent 适配器负责映射 |
| 服务 | [Cordis 作用域](../../packages/plugin/runtime/src/cordis-host.ts)隔离聊天、存储、工作区、文件、媒体。应用 SDK 暴露受控上下文 | [服务协议](../../packages/plugin/host/services/contracts.js)有固定方法表。插件可提供的业务方法仅 `decisions.evaluate`，其余宿主方法按环境装配 |
| 信任边界 | Node 宿主入口属于受信任可执行代码。应用 iframe 只隔离页面。编辑器项目禁用 Node 入口 | 插件的 Agent 模块使用执行 Worker，UI 使用视图租约。宿主侧适配器决定哪些操作可用 |

**容易混淆的三点**

- 源清单、安装产物和运行时身份是三件事。SDK 插件源清单的 `schemaVersion: 2` 与原生插件的 `schemaVersion: 1` 不在同一版本序列。
- 系统的「插件」管理页管理 Extension。DSH 社区市场的[搜索与安装](../../apps/server/src/modules/applications/service.ts)属于 Application 路径。保留市场代码不代表工作台已开放入口。
- [应用目录](../../apps/client/src/workbench/pages/applications/catalog-store.ts)按 ID 隐藏项目服务，并单独加载用户项目。单凭 `ui: false` 不能推断包是否应该出现在某个管理界面。

## 一次操作跨过哪些边界

### 用户操作应用页面

1. 应用沙箱发出工具请求。[页面桥](../../apps/client/src/workbench/pages/applications/run/application-frame.tsx)绑定当前应用 ID。工作台自己的[项目 API](../../apps/client/src/api/applications/projects.ts)则明确指定内置服务 ID。
2. Client 通过[命令传输](../../apps/client/src/transport/index.ts)请求 Server。[命令目录](../../apps/server/src/bootstrap/commands.ts)分发到 Applications。状态事件通过[事件通道](../../apps/client/src/transport/events.ts)回到客户端。
3. [Server 应用宿主代理](../../apps/server/src/modules/plugins/runtime.ts)按需启动 Node 子进程并配置启用的应用。[应用宿主服务](../../packages/plugin/runtime/src/service.ts)核对工具归属与工具策略，转给已加载的实现。
4. 数据和文件操作沿现有连接回到 Server，由相应模块校验应用身份、工作区归属和访问范围。应用代码不应直接接触其他应用的连接。

### Agent 调用应用工具

1. [AgentRuntimeHost](../../apps/server/src/modules/agent/host.ts)拒绝调用方注入 `resources.applications`。有应用身份时，Server 解析该应用的工具、技能和 `agentAccess`，普通宿主会话没有该应用资源。
2. [Pi 工具装配](../../apps/agent-runtime/src/engines/drivers/native/agent/runtimes/pi/tools/index.ts)将工具交给 Agent。[Supervisor](../../apps/server/src/modules/agent/runtime/supervisor.ts)收到调用时再次核对任务、所属应用、工具名单。
3. [Applications](../../apps/server/src/modules/applications/service.ts)核对聊天权限。项目开发工具还会校验当前工作区，纯参考查询除外。最终调用同一应用宿主。
4. RSS 的包清单没有 `chat` 权限。授予它创建自己会话的能力无法解决普通宿主聊天如何读取订阅的问题。

### 插件参与宿主工作流

- UI 侧由工作台装配插槽、按需打开视图。Server 用租约绑定会话，经过[服务分发](../../packages/plugin/host/services/dispatch.ts)和[桌面适配](../../apps/server/src/bootstrap/extensions.ts)访问模型、配置或会话数据。
- Agent 侧通过[来源快照](../../apps/agent-runtime/src/extensions/sources.ts)和[本次操作](../../apps/agent-runtime/src/extensions/execution/operation.ts)选择提供者，处理状态事务、取消、嵌套调用和重复提供者。角色协作可在此调用智能判断。该提供者随执行上下文变化，不能假定在应用宿主中常驻。
- [现有边界测试](../../packages/plugin/host/test/boundaries.test.mjs)要求宿主和消费端生产代码独立于外部 Extension SDK 及其映射器。公共契约应位于更低的依赖层。

## 宿主功能归属建议

以 [Server 装配](../../apps/server/src/bootstrap/services.ts)、[Server 命令](../../apps/server/src/bootstrap/commands.ts)、[工作台页面](../../apps/client/src/workbench/pages)和[工作台外壳](../../apps/client/src/workbench/shell)为清单。将用户界面、领域操作和底层授权分开判断。

| 功能 | 必须保留的宿主职责 | 可迁移部分与时点 |
| --- | --- | --- |
| 启动、窗口、路由、原生对话框、故障恢复 | 进程、会话连接、导航容器、用户选择路径、恢复与诊断 | 菜单动作可以贡献。核心恢复路径在所有插件失效时仍可用 |
| Agent、模型、智能体配置 | 模型凭据、协议、任务、取消、审批、Agent 适配 | 可选命令、工具、事件、协作流程沿现有插件路径 |
| 聊天、对话历史、消息与上下文 | 基础输入和渲染、会话归属、持久化、模型发送与权限 | 消息动作、侧栏、链路查看和摘要按扩展点提供 |
| 工作区、文件、附件、预览 | 路径解析、授权、读写、文件变更、系统文件选择和基础浏览 | 格式预览、转换与导出有第二个消费者时再拆 |
| Git 版本 | 工作区确认、受控 Git 命令、变更通知、破坏性操作确认 | P3 先抽「版本」面板的注册，Git 执行留在 Server |
| 媒体、后台任务 | 文件连接、任务所有权、进程限额、取消和清理 | 合成流程和预设属于业务包。沿用[媒体服务](../../apps/server/src/modules/media/service.ts) |
| 知识库 | 连接授权、托管进程、会话可见范围 | 保留[独立 SDK、服务与应用](../../packages/knowledge)，按需接协议适配器，避免搬迁索引 |
| 系统设置、外观、数据库管理 | 配置库初始化和修复、全局主题、账户及凭据 | 插件自行贡献设置项。专属分析页面再评估 |
| 技能、插件管理 | 发现、启停、可信来源、风险提示、卸载与撤权 | 业务技能随贡献登记，保留用户技能目录 |
| 应用首页、应用库、我的应用 | 启动器、固定偏好、沙箱、授权和已保存版本运行 | 创建、编辑、诊断和模板逐步由项目开发模块提供 |
| 中枢、办公室、头像与设计系统 | 当前页面与主题协议照常工作，组件库保持普通依赖 | 有真实可替换需求后再评估视图贡献。组件与样式无需运行时注册 |

## 内置包迁移清单

| 登记名 | 当前特征 | 目标与回归重点 |
| --- | --- | --- |
| `application-projects` | 无头应用、工作区、开发会话与编译 | 保留受保护身份。先分离运行读取与编辑，再考虑独立停用开发功能 |
| `app-workshop` | 原应用工坊，独立工程布局 | 保留原样，不自动转换历史项目 |
| `rss-reader` | `plugin.config.ts`、对外能力、工具、设置、UI 缓存 | P2 只读服务试点，验证订阅和阅读状态 |
| `story` | 页面、宿主入口、聊天和知识库 | 保留作品目录与会话归属，按需开放服务 |
| `film-workshop` | 页面、宿主入口、工作区文件 | 回归媒体任务、文件范围与取消 |
| `pocket-civilization` | 沉浸式页面、工作区、聊天 | 回归存档、长任务和会话恢复 |
| `gameplay-lab` | 自定义页面入口、工作区和文件 | 保留自定义入口、模板和用户数据 |
| `design-studio` | 全屏页面和工作区文件 | 回归文件授权、预览与导出 |
| `learning` | 学习页面、工作区、聊天 | 保留课程数据和独立会话 |
| `docs-reader` | `plugin.config.ts`、内部工具、离线索引 | 保留离线阅读与外链限制 |
| `chat-playground` | 工具与技能数组、嵌入视图 | 作为新旧 SDK 工具、审批、会话和视图的对照样例 |
| `design-system-lab` | 无额外权限的沉浸式页面 | 验证纯 UI 工程无需接入服务和 Agent |
| `decisions` | SDK 插件，提供智能判断和命令 | 保留会话提供者、输出约束及设置 |
| `collaboration` | SDK 插件，消费判断能力 | 回归命令、活动、暂停恢复和提供者缺失 |
| `session-ledger` | 原生 UI 插件，顶部操作及弹窗 | 保留只读租约、临时摘要和弹窗生命周期 |

外部安装应用、DSH 兼容包、工作区内创建的项目和用户安装的插件各自采用已有来源规则。迁移演练还需分别覆盖这四类来源。
