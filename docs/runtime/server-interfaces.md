# Server 业务接口

Node Server 提供桌面与 Web 共用的业务接口，使用 `POST /api/commands/<name>` 和 Bearer 认证。认证后的 `GET /api/commands` 返回当前命令清单；注册入口见 [bootstrap/commands.ts](../../apps/server/src/bootstrap/commands.ts)。故事与酒馆业务由[故事工坊](../apps/builtins/story.md)实现，协作流程由[角色协作插件](../extensions/collaboration.md)管理。

## 覆盖范围

| 模块             | 提供的能力                                                      |
| ---------------- | --------------------------------------------------------------- |
| Agent 与沙箱     | 任务、协作、会话、审批、取消、工具目录、沙箱状态与初始化        |
| 模型与智能体配置 | Provider、模型发现、模型保存、智能体配置库与自定义智能体        |
| 工作区登记       | 默认工作区、创建、编辑、移除登记                                |
| 数据库维护       | 初始化、状态、配置库重建、工作区库重建                          |
| 工作区文件       | 列表、读取、可选读取、写入、批量事务、删除、监听、取消监听      |
| 原生工作区操作   | `invoke_workspace_plugin_action` 调用已启用内置插件的私有操作 |
| 聊天记录         | 列表、读取、保存、未读标记、删除                                |
| 技能             | 列表与分组、保存、市场搜索、GitHub/ZIP 安装、移除               |
| 知识库           | 连接配置、会话凭据、本地托管服务的启动、停止与重启      |
| 应用             | 本地/市场安装、检查、启停、移除、UI、工具、授权、数据和聊天连接 |
| 插件             | 安装、检查、启停、配置、移除、UI 与宿主服务                     |
| 系统交互         | 本机文件与目录选择、应用工作区交互回复                          |

请求封装由各命令定义，不能统一假设为 `{ "input": {...} }`。Agent、模型及工作区登记命令见 [服务说明](server.md)、[配置接口](server-settings.md)和[工作区管理](server-workspaces.md)；应用与知识库的部分顶层参数如下。插件命令以 [plugins/service.ts](../../apps/server/src/modules/plugins/service.ts) 为准。

| 命令                                                             | 顶层参数                                                                         |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `get_knowledge_service_status` | `{}` |
| `save_knowledge_service_settings` | `{ "input": { "mode": "managed", "port": 4318, "autoStart": false } }` |
| `get_knowledge_service_connection` | `{ "sessionId": "..." }` |
| `start_knowledge_service`、`stop_knowledge_service`、`restart_knowledge_service` | `{}` |
| `connect_application_data`        | `{ "applicationId": "..." }`                                                     |
| `list_application_capabilities`                                  | `{}`                                                                             |
| `request_application_data`                                       | `{ "connection": "...", "request": { "version": 1, "method": "storage.keys" } }` |
| `disconnect_application_data`                                    | `{ "connection": "..." }`                                                        |

## 文件、存档与版本控制

文件路径限制在指定工作区内，拒绝上级路径逃逸和越界符号链接。批量写入先准备暂存文件和旧文件备份，支持 `revisionCondition`，版本冲突返回 `409 REVISION_CONFLICT`。写入失败时回滚；回滚本身失败则保留暂存目录及 `recovery.json`，返回 `ROLLBACK_FAILED`，供人工恢复。它保证服务内批量写入的互斥与失败恢复，不是断电后自动恢复的文件系统事务。

聊天使用 `.mewvis/chats/<id>/` 的 `meta.json`、`messages.json`、`options.json`；既有聊天的 `workspaceId` 和 `origin` 不能改写，损坏记录不会因读取而被覆盖。故事登记与酒馆存档的读写由故事应用负责。

`invoke_workspace_plugin_action` 接收 `input.pluginId`、`workspacePath`、`action` 和可选的 `args`。Server 加载受信任的内置包，只执行插件导出的方法。宿主界面不能传入入口路径或直接要求运行任意命令。

[Git 插件](../architecture/extensibility.md#会话原生侧栏)使用随包分发的 Rust 程序和内嵌 libgit2。插件通过绝对路径启动程序，在工作区目录通过标准输入传入单次 JSON 请求，不查找系统 `git`。工作区根目录必须有自己的仓库。历史文件恢复只更新所选文件的工作树内容，保留暂存区和 HEAD。切换分支要求先处理当前变更。

## 知识库

宿主只管理服务连接和托管进程。保存设置的 `mode` 可选 `disabled`、`managed` 或 `external`。已有服务使用 `endpoint` 和可选的 `token`。状态接口不返回令牌，宿主前端使用当前会话 ID 单独取得连接信息。切换服务会使旧会话失效。

[知识库应用](../architecture/knowledge-app.md)通过 [SDK](../architecture/knowledge-sdk.md) 访问供应商连接、文档、任务和索引。[聊天检索](../architecture/rag.md)使用相同的服务连接。

## 插件、应用与技能

应用页和插件页读取同一份静态目录。插件页展示全部条目，应用页按 `enabled && hasPage` 筛选。`category` 用于展示分类。项目预览不登记插件。发布后的项目按 `workspaceId` 关联到原有卡片。

| 命令 | 请求体 | 结果 |
| --- | --- | --- |
| `list_plugins` | `{ "input": {} }` | 按包名标识的插件清单，含页面、权限、模块、配置和对外能力摘要 |
| `inspect_plugin` | `{ "input": { "sourcePath": "/path/to/dist/mewvis" } }` | 安装前的静态清单和内容摘要 `review` |
| `install_plugin` | `{ "input": { "sourcePath": "/path/to/dist/mewvis", "review": "...", "enabled": true } }` | 已安装的插件 |
| `configure_plugin` | `{ "input": { "id": "@example/reader", "enabled": false } }` | 更新后的插件，可同时传入 `config` |
| `remove_plugin` | `{ "input": { "id": "@example/reader" } }` | 删除的包名和安装路径 |
| `inspect_project_plugin` | `{ "input": { "workspaceId": "..." } }` | 已保存版本的静态清单和内容摘要 |
| `publish_project_plugin` | `{ "input": { "workspaceId": "...", "review": "..." } }` | 经用户确认的新安装或更新 |
| `list_plugin_references` | `{}` | 已启用的斜杠引用入口 |
| `search_plugin_references` | `{ "input": { "pluginId": "@mewvis/rss-reader", "referenceId": "subscription", "resourceIds": [], "query": "少数" } }` | 当前层的匹配资源 |
| `get_application_runtime` | `{ "input": { "applicationId": "@example/reader" } }` | 单个已启用应用的工具、页面和加载状态 |

安装只接受已构建的插件包。宿主校验清单、权限和入口，复制到 `<dataDir>/apps/<应用命名空间>/package`，将登记和设置原子写入 `<dataDir>/plugins.json`。移除仅清理安装包和对应登记。`settings.yaml`、`storage.sqlite` 和应用工作区保留在原命名空间。插件变更后宿主发送 `plugins_changed`，工作台刷新目录和界面插槽。

`list_application_capabilities` 列出已启用、受信任的插件能力。工作区对话只读取显式声明的引用入口。本地安装包独立启动进程，内置插件共用进程。页面只能调用已声明依赖且通过宿主授权的服务。应用 UI 工具和文档由 Server 按需启动的 `app-host/service.mjs` 提供。停用或移除插件时，宿主撤销服务和数据连接、取消相关任务并通知聊天宿主。

技能支持 SkillsMP 搜索、GitHub 目录或安装命令解析、本地 ZIP 安装。「探索发现」的「全部」在没有输入关键词时也会加载技能；SkillsMP 公开接口要求关键词，因此服务端用通用词 `skill` 获取候选列表，并分别以 `stars` 和 `recent` 对应「最热」「最新」。安装限制 500 个文件、50 MiB，拒绝 ZIP 路径逃逸、链接和特殊文件。上传来源保留 `upload:` 技能 key，分组与默认组保存在配置库。相同目标技能已存在时返回冲突，要求先移除或更换名称。

## 数据库维护

配置库当前为 schema v32，并保留历史升级规则，详见[配置接口](server-settings.md#存储与错误处理)。桌面和 Web 的 Node 后端共用数据目录，同一时刻仅启动一个后端；使用 `<dataDir>/apps/.layout.lock` 的操作系统文件锁互斥，进程崩溃后锁自动释放。切换启动入口前先正常退出当前进程。

配置库初始化失败时，Server 仍提供认证后的状态与重建接口。重建先准备新库、恢复可匹配表、校验完整性和外键，再替换旧库。旧文件保留为 `*.backup-<uuid>`，路径通过原 `DatabaseRestoreReport.warnings` 返回。锁冲突返回可重试错误，不把锁冲突当作数据损坏。无法读取的损坏库允许重建空库，但原文件始终保留备份。

工作区数据库目前沿用空业务 schema；旧表会列入 `skippedTables`，数据仍可从备份读取。重建接口是显式维护操作，不会在普通读写失败时自动触发。

## 宿主交互适配

文件监听和应用工作区交互统一使用 SSE。建立事件订阅后再发起操作；桌面需要选目录时使用 Tauri 原生交互，Web 使用 Node 原生选择器。

- `watch_workspace_files` 仍返回 watch ID；文件变化发送 `workspace_files_changed`，payload 为 `{ "watchId": "..." }`。不传 `onChange` Channel。停止监听仍调用 `unwatch_workspace_files`。
- 应用工作区需要选择目录时发送 `application-workspace:interaction`：`{ "requestId": "...", "applicationId": "...", "kind": "pick-directory" }`。宿主回复绝对目录路径或 `null`。
- 需要共享确认时，同一事件的 `kind` 为 `confirm-share`，附带 `path`、`applications`。宿主回复 `true` 或 `false`。
- 回复使用新增命令 `answer_application_workspace_interaction`，参数为 `{ "input": { "requestId": "...", "value": ... } }`。等待上限 60 秒；ID 仅能使用一次。SDK 请求不能传 `approved` 等字段绕过宿主确认，应用被撤权后待处理交互立即失效。
- 应用聊天请求沿用 `application-chat:request`，附带宿主生成的 `connectionId`。通过原 `post_application_chat` 回复。宿主重启后旧连接回复被拒绝；`application-chat:disconnect`、`application-chat:revoke` 的 SSE payload 分别使用 `{ "connectionId": "..." }`、`{ "applicationId": "..." }`。

Web 前端已通过统一传输层消费这些事件，通过本机 Node 打开原生文件/目录选择器，并提供共享确认弹窗。使用 `pnpm dev:web` 同时启动页面和 Node API；详见 [Web 启动与连接](server.md#启动-web-页面)。
