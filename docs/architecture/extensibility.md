# 应用与宿主插件边界

Mewvis 只有一种插件工程。插件通过 `plugin.config.ts` 声明自己提供的功能，包名标识数据和安装实例。一个插件可以同时提供应用页面、Agent 工具、命令和可供其他插件调用的服务。

`category` 用于管理页分类，可显式设为 `application`、`extension`、`service`。省略时，有 `app` 的项目归为应用，有 `contributes`、`tools` 或 `skills` 的项目归为扩展，其余归为服务。只有提供页面的插件才能声明为应用。应用库依据 `app` 显示入口。分类不会授权或启动任何模块。

## 如何选择入口

先看谁拥有数据、谁发起调用，以及代码需要在哪个环境执行。两种体系都能提供工具和技能，单凭这两项无法判断归属。

| 需求 | 当前入口 | 已有示例 |
| --- | --- | --- |
| 在自己的页面操作私有数据 | 应用 UI 和应用 SDK | [RSS 阅读器](../apps/builtins/rss-reader.md) |
| 由工作台和专用开发会话操作同一批项目 | 内置应用的 `entry` 和受限工具集 | [本地应用项目](../apps/host.md#本地应用项目) |
| 给当前会话添加命令、事件或中间件 | 插件 Agent 模块 | [角色协作](../extensions/collaboration.md) |
| 在宿主预留位置展示操作或面板 | 插件 UI 模块和插槽 | [会话链路与插槽](extensions.md#ui-消费点) |
| 按约定让其他插件调用判断逻辑 | 宿主声明的服务协议和插件提供者 | [智能判断](../extensions/decisions.md) |

### 无头应用的调用路径

[应用项目服务](../../apps/plugins/builtins/application-projects/plugin.config.ts)省略 `app`，工具链只打包宿主入口。插件运行时 加载已启用的应用时，分别处理宿主模块和页面声明。[Cordis](../../packages/plugin/runtime/src/cordis-host.ts)负责宿主模块的依赖注入和释放。是否出现在启动器由工作台决定，当前[应用目录](../../apps/client/src/workbench/pages/applications/catalog-store.ts)单独过滤了项目服务的 ID。

工作台点击「更新预览」和开发助手请求编译，都会调用 `app_project_build`。前者经过[项目 API](../../apps/client/src/api/applications/projects.ts)，后者受[开发工具名单](../../apps/plugins/builtins/application-projects/main/contracts.ts)和当前会话工作区约束。保存正式版本只在工作台提供。已保存项目的激活仍需[项目服务校验构建](../../apps/server/src/modules/applications/project-runtime.ts)。

[系统绑定](../../apps/server/src/modules/plugins/system.ts)指定受信任的项目编辑器和实例命名空间。[实例表](../../apps/server/src/modules/plugins/instances.ts)记录每个沙箱的所有者，停用提供者会撤销它的实例。草稿和普通页面只运行浏览器代码。带有后台入口或跨插件依赖的项目先保存版本，再由用户确认发布。宿主从已保存快照生成本地安装包，核对内容摘要，按包名注册，更新时保留原数据目录。`workspaceId` 仅用于关联来源，不能从清单自行指定。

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
## 接入边界

独立页面来自 `app`，宿主界面插槽和 Agent 模块来自 `contributes.modules`。工具、技能与服务可以和它们共用同一包。具体示例见[插件开发](../extensions/development.md)。

应用会话归属与宿主插件启用列表是不同概念。前者决定谁可以管理会话，后者影响会话可以使用哪些扩展能力。[Server](../../apps/server/src/modules/agent/host.ts)根据应用身份装配资源，[运行管理器](../../apps/server/src/modules/agent/runtime/supervisor.ts)在调用时核对任务、应用和工具授权。普通宿主聊天不会因用户启用了 RSS 阅读器就获得其订阅工具。

插件可通过 `host.required` 和 `host.optional` 请求宿主已有的方法。当前[插件可提供的服务名单](../../packages/plugin/host/services/contracts.js)仅包含 `decisions.evaluate`。该机制与应用宿主内部的 Cordis 服务注册分别运行，默认没有跨应用的通用调用入口。

插件以包为单位安装和启停。服务、命令和会话在各自的调用边界内单独校验参数、来源和范围。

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

### 验证入口

在仓库根目录执行以下命令。

- `pnpm test:plugin` 检查协议、依赖、[内置包身份与插槽](../../packages/plugin/host/test/builtins.test.mjs)及[独立读取行为](../../packages/plugin/host/test/read-service.test.mjs)。
- `pnpm --filter @mewvis/server test` 包含[跨进程测试](../../apps/server/test/integration/plugin-services.test.mjs)，覆盖页面连接、撤权、替换、停用和子进程重启。
- `pnpm --filter @mewvis/server test:rss` 构建 Runtime 和内置应用，使用本地模拟模型测试真实 Pi 对话、审批、文章引用、工具白名单和授权隔离。`pnpm --filter @mewvis/rss-reader test` 覆盖缓存兼容性和查询结果。
- `pnpm --filter client test:app-host:services:browser` 使用临时目录、真实 Server、应用宿主及沙箱测试页面。默认运行 Chromium 和 WebKit。需要可用的 Playwright 及对应浏览器，可以通过 `MEWVIS_PLAYWRIGHT_MODULE` 指定 Playwright 模块入口。
- `pnpm test:extensions` 覆盖现有插件路径。
