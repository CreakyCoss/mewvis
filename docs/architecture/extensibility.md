# 应用与宿主插件边界

Mewvis 只有一种插件工程。插件通过 `plugin.config.ts` 声明自己提供的功能，包名标识数据和安装实例。一个插件可以同时提供应用页面、Agent 工具、命令和可供其他插件调用的服务。

`category` 用于管理页分类，可显式设为 `application`、`extension`、`service`。省略时，有 `app` 的项目归为应用，有 `contributes`、`tools` 或 `skills` 的项目归为扩展，其余归为服务。只有提供页面的插件才能声明为应用。应用库依据 `app` 显示入口。分类不会授权或启动任何模块。

## 如何选择入口

先看谁拥有业务规则、谁发起调用，以及代码需要在哪个环境执行。宿主负责发现和启停插件、校验调用身份与工作区范围、管理进程和挂载界面。插件负责业务行为和数据。只有其他调用方也需要的能力才需要单独声明为对外服务。

| 需求 | 当前入口 | 已有示例 |
| --- | --- | --- |
| 在自己的页面操作私有数据 | 应用 UI 和应用 SDK | [RSS 阅读器](../apps/builtins/rss-reader.md) |
| 由工作台和专用开发会话操作同一批项目 | 内置应用的 `entry` 和受限工具集 | [本地应用项目](../apps/host.md#本地应用项目) |
| 给当前会话添加命令、事件或中间件 | 插件 Agent 模块 | [角色协作](../extensions/collaboration.md) |
| 在宿主预留位置展示操作或面板 | 插件 UI 模块和插槽 | [会话链路与插槽](extensions.md#ui-消费点) |
| 按约定让其他插件调用判断逻辑 | 宿主声明的服务协议和插件提供者 | [智能判断](../extensions/decisions.md) |

### 无头应用的调用路径

[应用项目服务](../../apps/plugins/builtins/application-projects/plugin.config.ts)省略 `app`，只提供后台功能。[Cordis](../../packages/plugin/runtime/src/cordis-host.ts)负责插件进程内的依赖注入和释放。跨进程调用由宿主核对身份、请求和返回值。工作台通过[共享目录](../../apps/client/src/workbench/plugin-catalog.ts)判断是否展示页面。无页面的服务仍能出现在插件管理中。

工作台点击「更新预览」和开发助手请求编译，都会调用 `app_project_build`。前者经过[项目 API](../../apps/client/src/api/applications/projects.ts)，后者受[开发工具名单](../../apps/plugins/builtins/application-projects/main/contracts.ts)和当前会话工作区约束。保存正式版本只在工作台提供。已保存项目的激活仍需[项目服务校验构建](../../apps/server/src/modules/applications/project-runtime.ts)。

[服务端发行配置](../../apps/server/src/config/plugin-grants.ts)为受信任的内置提供者保留实例命名空间，并指定唯一的项目构建提供者。[插件配置](../../apps/plugins/builtins/application-projects/plugin.config.ts)用 `projectBuilds.read` 和 `projectBuilds.package` 指定读取构建和打包的工具。宿主校验来源、启用状态和发行授权。普通安装包无法自行获得这些能力，也不能占用保留的实例身份。

[实例表](../../apps/server/src/modules/plugins/instances.ts)记录每个沙箱的所有者，停用提供者会撤销它的实例。草稿和普通页面只运行浏览器代码。带有后台入口或跨插件依赖的项目先保存版本，再由用户确认发布。宿主从已保存快照生成本地安装包，核对内容摘要，按包名注册，更新时保留原数据目录。`workspaceId` 仅用于关联来源，不能从清单自行指定。

**当前限制**　开发工具和已保存项目的构建读取仍由同一个包提供。停用项目服务会影响依赖它的已有项目。若要独立关闭编辑功能，需先分开构建读取和源码编辑，并验证草稿损坏或编辑工具关闭时仍能启动已保存版本。预览和正式运行继续使用各自的存储与会话。

## 当前应用命名

| 层次              | 名称                                                                     |
| ----------------- | ------------------------------------------------------------------------ |
| 导航与路由        | 应用浏览 `/apps`、运行 `/apps/:applicationId`、编辑 `/apps/projects/:projectId/edit`                    |
| 公共开发包        | `@mewvis/plugin-sdk`、`@mewvis/plugin-dev`                                     |
| CLI | `mewvis-plugin`，仓库根目录可用 `pnpm run plugin` |
| SDK 工厂与类型    | `defineApplication`、`MewvisApplicationContext`、`ApplicationChatClient` |
| 原生安装清单      | `mewvis.app`；`mewvis.ui` 继续声明应用界面                               |
| Node 宿主与内置包 | `packages/plugin/runtime`、`apps/plugins/builtins`                        |
| 身份与协议        | `applicationId`、`application` 来源、`application:*` 桥接消息            |
| 数据根目录        | 产品数据目录下的 `apps/`                                                 |
| 数据权限          | `application-data`、`application-workspaces`                             |
| 通用文档          | `docs/apps`                                                              |
| 应用自有文档      | `apps/plugins/builtins/<应用目录>/README.md` 或其 `docs/`             |

## 源码目录归属

`packages/plugin/` 下的 `sdk` 和 `dev` 提供开发接口和工具链。`contracts` 定义协议，`host` 管理注册和能力调用，`runtime` 运行插件自带的 Node 入口，`adapters` 连接宿主已有的执行环境。

内置插件统一放在 `apps/plugins/builtins/`，按目录名登记到 [registry.json](../../apps/plugins/registry.json)。项目的 `main/` 保留业务实现，`plugin/` 负责入口、工具与服务注册。独立页面和宿主 UI 扩展可以共存。详见[工程规范](../apps/development.md)。

[内置构建器](../../apps/plugins/scripts/build.mjs)对单个插件和整包构建使用相同的流程。只有源码登记表中的目录可提供 `plugin/build.mjs`。可选的 `prepare()` 在校验和编译前准备资源。应用工坊和应用项目生成运行环境，文档中心生成离线文档，故事工坊生成技能并检查注册，调试台生成子视图。可选的 `buildNative(modulesRoot)` 在打包贡献模块时写入原生资源。普通工程的 CLI 打包、应用内预览、安装、检查和运行均不会自动加载该脚本。

## 插件目录与数据归属

[插件注册表](../../apps/server/src/modules/plugins/registry.ts)合并随宿主发布的包和本地安装记录。`package.json` 的 `name` 标识包，`contributes.id` 标识贡献模块。安装、配置、启停和数据目录使用包名。`plugins.json` 保存本地登记与偏好。

[应用页](../../apps/client/src/workbench/pages/applications/index.tsx)和[插件管理页](../../apps/client/src/workbench/pages/extensions/index.tsx)共用 `list_plugins`。应用库展示已启用、加载正常且有页面的插件。已发布的本地项目通过 `workspaceId` 与项目卡片关联，避免出现两个启动入口。

统一插件工程时采用一次性切换。保留包名、项目与工作区标识、已保存版本和业务数据。首页固定项、排序、插件配置、启停覆盖和权限偏好不随旧格式迁移。运行时只读取新格式。回退到旧版本时，需配套使用切换前的应用、项目与工作区备份。

## 接入边界

独立页面来自 `app`，宿主界面插槽和 Agent 模块来自 `contributes.modules`。工具、技能与服务可以和它们共用同一包。具体示例见[插件开发](../extensions/development.md)。

应用会话归属与宿主插件启用列表是不同概念。前者决定谁可以管理会话，后者影响会话可以使用哪些扩展能力。[Server](../../apps/server/src/modules/agent/host.ts)根据应用身份装配资源，[运行管理器](../../apps/server/src/modules/agent/runtime/supervisor.ts)在调用时核对任务、应用和工具授权。普通宿主聊天不会因用户启用了 RSS 阅读器就获得其订阅工具。

插件可通过 `host.required` 和 `host.optional` 请求宿主已有的方法。当前[插件可提供的服务名单](../../packages/plugin/host/services/contracts.js)仅包含 `decisions.evaluate`。该机制与应用宿主内部的 Cordis 服务注册分别运行，默认没有跨应用的通用调用入口。

插件以包为单位安装和启停。服务、命令和会话在各自的调用边界内单独校验参数、来源和范围。

### 会话原生侧栏

[Git 版本管理](../../apps/plugins/builtins/git/plugin.config.ts)默认启用，提供会话「版本」侧栏和文件树变更标记。插件在 `contributes.modules.ui` 下声明 `native: true`、`workspace.actions`、`workspace.fileDecorations` 以及 `session.sidebar` 视图，并声明 `workspace-files` 和 `process` 权限。

| 位置 | 职责 |
| --- | --- |
| [编译时登记](../../apps/client/scripts/app/native-plugins.mjs) | 按内置插件登记表读取静态配置，汇总 `plugin/ui.tsx` 和可选的 `main/styles.css`。运行时清单无法指定前端导入路径 |
| [工作台](../../apps/client/src/workbench/native-sidebars.tsx) | 将启用的内置包及局部视图 ID 与编译结果匹配，注入当前工作区的调用与文件变化订阅。普通插件沿用沙箱和租约 |
| [工作区操作入口](../../apps/server/src/modules/plugins/workspace.ts) | 通过 `invoke_workspace_plugin_action` 校验内置来源、启用状态、权限和工作区路径。按插件串行调用已打包的处理函数。停用时取消任务并拒绝后续调用 |
| [插件界面](../../apps/plugins/builtins/git/plugin/ui.tsx) | 组合[版本面板](../../apps/plugins/builtins/git/main/components/VersionPanel.tsx)、[历史面板](../../apps/plugins/builtins/git/main/components/HistoryPanel.tsx)和[文件标记](../../apps/plugins/builtins/git/main/decorations.ts) |
| [插件私有操作](../../apps/plugins/builtins/git/plugin/workspace.ts) | 声明可调用的方法，[服务入口](../../apps/plugins/builtins/git/main/server/service.ts)通过绝对路径启动插件自己的 [Rust 引擎](../../apps/plugins/builtins/git/main/engine/src/main.rs)，由 libgit2 负责仓库操作。操作不登记为 Agent 工具或跨插件服务 |

工作区的私有操作只面向内置信任代码，在 Server 进程内运行。普通安装包和用户项目无法声明原生入口。需要共享数据时应另行声明对外服务。停用后，工作台卸载插件视图、移除文件标记并释放订阅，原先打开的「版本」面板回到「文件」。

#### 内置插件的原生程序

[Git 构建脚本](../../apps/plugins/builtins/git/plugin/build.mjs)通过 `buildNative(modulesRoot)` 编译当前目标平台的引擎并附带依赖许可。程序随 `modules/workspace.mjs` 一起分发，运行时通过 `process` 权限和宿主的工作区进程接口执行，沿用超时、输出限制和停用取消机制。

[Git 构建脚本](../../apps/plugins/builtins/git/plugin/build.mjs)按 `NODE_RUNTIME_TARGET` 选择平台，用 Cargo 和锁定依赖编译 `mewvis-git`，Windows 使用 `mewvis-git.exe`。程序内嵌 libgit2。已安装的桌面与 Web 宿主均无需系统 Git、Rust 或 Cargo。缺少程序时直接报告包不完整。`pnpm --filter @mewvis/git build` 可以单独构建完整内置包，`pnpm --filter @mewvis/git test` 在无系统 Git 的环境中验证引擎。

#### Git 数据位置

- 普通仓库在工作区根目录的 `.git/` 保存对象、引用、暂存区和仓库配置。链接工作树的 `.git` 可能是指向实际 Git 目录的文件，插件遵循 Git 自己的解析规则。工作区根目录没有仓库时不会沿用父目录的仓库。
- 默认工作区为 `~/.mewvis/default-workspace/`。自选工作区使用所选目录。插件沿用现有仓库，未提交内容留在工作区，本次调整无需迁移。插件启停偏好保存在数据目录的 `plugins.json`。版本历史不写入 `workspace.db` 或插件数据目录。
- 查看状态不会初始化仓库、改写索引或补写 `.gitignore`。用户显式选择初始化时才创建仓库并补充本地数据忽略规则。部分提交和撤销只针对所选文件。确认恢复历史文件只覆盖工作树中的目标文件，保留当前 HEAD 和暂存区。

## 统一扩展协议与只读服务

`packages/plugin/` 中的两个私有包负责描述和检查扩展。Server 与应用宿主已支持受控的只读调用。内置 RSS 阅读器通过 `plugin.config.ts` 声明订阅目录和文章查询。`@mewvis/plugin-dev` 将对外能力写入应用安装清单，宿主按需绑定。插件沿用现有入口。

- [plugin-contracts](../../packages/plugin/contracts/src/index.ts) 定义内部描述 `schemaVersion: 1`。一个包可保留应用和插件各自的身份。页面、服务、工具、技能、命令、视图、设置、事件和中间件分别声明。`binding` 只标识宿主登记的实现。清单不能指定安装实例、信任级别或授权。
- [plugin-host](../../packages/plugin/host/src/index.ts) 的 `planPluginBindings(descriptors, methods)` 在单个作用域内生成静态目录。调用方传入候选描述和已登记的方法。重复身份会使候选目录无效。同一服务主版本的提供者冲突时双方均不可用。必需依赖缺失或成环会阻止相关贡献，可选依赖缺失只产生诊断。

宿主用 [defineReadMethod](../../packages/plugin/contracts/src/service.ts) 定义只读方法的输入、输出和限制。`request` 与 `result` 分别校验请求和结果，字节上限按 `input` 和 `value` 的 UTF-8 JSON 计算。目录中存在绑定仅表示静态依赖满足，调用者仍需单独授权。

### 一次读取如何执行

1. [PluginServices.registerRead](../../apps/server/src/modules/plugin-services/service.ts) 从已启用且声明权限的内置插件或已审核安装包中解析提供者。运行时从对应 Cordis 作用域取得 `pluginRead`，核对方法和版本。草稿实例不能取得此绑定。
2. Server 通过 `grant` 和 `revoke` 管理具体贡献、安装实例、用户与会话范围内的资源授权。`connect` 产生绑定消费方身份的客户端。管理操作只在 Server 内部可用。授权保存在内存中，重启 Server 后需要重新授权。
3. 客户端可以用 `supports` 查询某方法是否可用。每次 `call` 都由 [ReadService](../../packages/plugin/host/src/read-service.ts) 重新检查方法、输入和资源范围。请求不能附带调用身份。未获准的资源和未知引用都返回 `DENIED`。
4. [Server 应用宿主](../../apps/server/src/modules/plugins/runtime.ts) 给这次读取分配独立的通信编号。[子进程](../../packages/plugin/runtime/src/plugin-reads.ts) 只把参数、获准资源和取消信号交给实现。返回值须符合结果结构、大小上限和本次资源引用，才能交给调用者。

取消调用、关闭客户端、撤权或超过 `timeoutMs` 会中止对应读取并丢弃迟到结果。应用宿主重启后，旧客户端永久失效。Server 显式执行 `rebind` 并新建连接后，同一安装实例仍可使用剩余授权。停用、替换或重连时发现清单和入口文件发生变化，原登记失效。

### 沙箱页面如何获得连接

消费方在 `plugin.config.ts` 用 `requires` 或 `optional` 显式声明服务、主版本和所需方法。宿主为内置页面和已审核的本地页面匹配实际提供者。必要依赖不可用时拒绝建立连接，可选依赖缺失时跳过。每个页面只能调用已声明的方法，资源引用按页面发放，不能复用其他页面或会话的引用。

```ts
requires: [{ service: "rss.articles", major: 1, methods: ["search"] }]
```

正式页面请求 UI 文档时，[Server](../../apps/server/src/modules/plugin-services/frames.ts) 核对安装记录与实际脚本、样式，为匹配的文档创建连接。[父页面](../../apps/client/src/api/applications/services.ts) 持有连接凭据，沙箱只通过该文档的 `MessagePort` 使用 [SDK 只读接口](../apps/ui.md#可选的只读服务)。切换或关闭页面后，父页面取消网络请求并释放连接。停用或替换消费方会使原授权失效。应用宿主重启后需要重新绑定并重新打开页面。

### 普通对话如何读取 RSS

工作区对话的 [`/` 菜单](../../apps/client/src/chat/react/composer/menus/reference.tsx)使用插件的 [`references` 声明](../../apps/plugins/builtins/rss-reader/plugin/references.ts)。`/RSS` 直接引用，`/订阅源 少数` 可搜索并选择订阅。入口允许多级资源选择，每级只返回标识和名称。消息中的 `plugin-reference` 持有 `target`，提交时 `pluginRefs` 只传 `pluginId`、`referenceId` 和 `resourceIds`。纯文本不会授予调用权限。

应用在 [plugin.config.ts](../../apps/plugins/builtins/rss-reader/plugin.config.ts) 的 `services` 指向[对外能力声明](../../apps/plugins/builtins/rss-reader/plugin/services.ts)。工具链将静态元数据写入发布清单，宿主只读展示[对外能力](../../apps/client/src/workbench/pages/applications/components/application-capabilities.tsx)和应用内部工具。每个方法只有一条定义，`audience` 可同时包含工作区对话和其他应用。允许其他应用调用的方法仍须通过调用方依赖和资源授权检查。

[Server](../../apps/server/src/modules/plugin-services/chat-references.ts)通过 `list_plugin_references` 返回显式声明的入口，不执行选择器。`search_plugin_references` 和提交都会逐层核对资源。只有声明的工具与当前任务允许工具的交集可以使用。显式选择替换当前组合，追问沿用上一轮，切换范围即清除旧的文章引用。应用专属对话、协作和子任务不继承这些工具。

单次调用结束即释放资源授权。删除对话、停用应用或关闭 Server 会清除相应的内存引用。已写入对话历史的资料不会被删除。

[RSS 提供者](../../apps/plugins/builtins/rss-reader/main/server/article-service.js)通过 `provideStorageReaders` 取得应用自己的 `getItem`。读取和界面共用[缓存解码](../../apps/plugins/builtins/rss-reader/main/cache.js)，兼容单块与分块缓存。阅读器仍是唯一的同步和缓存写入方。通过阅读器新增的订阅会在保存设置时获得独立标识和起始时间，已有订阅无需改写。重新订阅同一地址会使旧引用失效。

| 方法 | 调用方与范围 |
| --- | --- |
| `rss.subscriptions.list` v1 | 向获准调用方返回名称和引用，不含订阅地址 |
| `rss.articles.search` v1 | 每次查一个当前订阅来源。可按标题、时间和游标筛选。查询结果包含同步状态，无正文和链接 |
| `rss.articles.read` v1 | 聊天只接受当前会话已返回的文章引用，并重新核对来源和当前订阅 |

聊天工具使用[单独的 Runtime 回传协议](../runtime/protocol.md#会话只读服务工具)。普通对话得不到阅读器的抓取、增删和导入工具。使用示例见[在工作区对话中查阅订阅](../apps/builtins/rss-reader.md#在工作区对话中查阅订阅)。

## 验证入口

在仓库根目录执行以下命令。

- `pnpm test:plugin` 检查协议、依赖、[内置包身份与插槽](../../packages/plugin/host/test/builtins.test.mjs)及[独立读取行为](../../packages/plugin/host/test/read-service.test.mjs)。
- `pnpm --filter @mewvis/server test` 包含[跨进程测试](../../apps/server/test/integration/plugin-services.test.mjs)，覆盖页面连接、撤权、替换、停用和子进程重启。
- `pnpm --filter @mewvis/server test:rss` 构建 Runtime 和内置应用，使用本地模拟模型测试真实 Pi 对话、审批、文章引用、工具白名单和授权隔离。`pnpm --filter @mewvis/rss-reader test` 覆盖缓存兼容性和查询结果。
- `pnpm --filter client test:app-host:services:browser` 使用临时目录、真实 Server、应用宿主及沙箱测试页面。默认运行 Chromium 和 WebKit。需要可用的 Playwright 及对应浏览器，可以通过 `MEWVIS_PLAYWRIGHT_MODULE` 指定 Playwright 模块入口。
- `pnpm --filter client test:app-host:git:browser` 通过真实 Server 和临时仓库[验证 Git 侧栏](../../apps/client/scripts/app/host/git-sidebar-browser.mjs)。浏览器配置同上。设置 `MEWVIS_GIT_SAMPLES=3` 可重复测量按钮出现、首次显示状态和文件刷新耗时。
- Git 回归应覆盖部分提交、分支限制、历史恢复、撤销确认、切换工作区时的迟到响应、停用后的焦点和局部重试。打开面板和一次文件刷新各请求一次状态，共用一个工作区监听。文件事件沿用宿主的 8 秒合并窗口。[真实仓库测试](../../apps/server/test/integration/git-plugin.e2e.mjs)覆盖只读状态、保留其他暂存文件、停用拒绝调用以及二进制文件恢复。
- [视图来源测试](../../apps/server/test/modules/extension-views.test.mjs)验证外部包复制原生视图标识也不能取得原生绑定。[服务连接测试](../../apps/server/test/integration/plugin-services.test.mjs)验证启停纯界面插件时其他内置服务的已有连接保持可用。
- `pnpm test:extensions` 覆盖现有插件路径。
