# Server 配置接口

[Node 后端服务](server.md)提供外观、模型与聊天智能体配置。协作流程在[角色协作插件](../extensions/collaboration.md)中管理。以下命令均通过已认证的 `POST /api/commands/<命令名>` 调用，参数及返回字段使用 camelCase。

点击侧边栏左下角的圆形「M」图标打开应用菜单，面板顶部显示应用名称，下面展示可用操作。选择「设置」打开 `/settings` 一级页面，可进入「外观」`/settings/appearance`、「模型设置」`/settings/llm` 和「沙箱设置」`/settings/sandbox`。各内页标题左侧均提供「返回设置」按钮。

## 命令与参数

| 命令                                | 请求体                                                      | 返回                               |
| ----------------------------------- | ----------------------------------------------------------- | ---------------------------------- |
| `get_appearance_settings`           | `{}`                                                        | `{settings, updatedAt}` 或 `null`    |
| `save_appearance_settings`          | `{input: AppearanceSettings, ifAbsent?: boolean}`             | `{settings, updatedAt}`              |
| `get_llm_settings`                  | `{}`                                                        | `{providers: [...]}`               |
| `save_llm_settings`                 | `{input: {providers: [...]}}`                               | 完整模型配置                       |
| `discover_provider_models`          | `{input: {apiFormat, apiEndpoint, apiKey?}}`                | `{models: [{modelId, modelName}]}` |
| `get_agent_settings`                | `{}`                                                        | `{agents: [...]}`                  |
| `get_agent_templates`               | `{}`                                                        | `{templates: [...]}`               |
| `add_agent_from_template`           | `{templateId}`                                              | 完整智能体列表                     |
| `reset_agent`                       | `{id}`                                                      | 完整智能体列表                     |
| `save_agent`                        | `{input: {id?, name, avatar, category, instructions, ...}}` | 完整智能体列表                     |
| `delete_agent`                      | `{id}`                                                      | 完整智能体列表                     |
| `get_agent_runtime_sandbox_status`  | `{}`                                                        | 沙箱开关及就绪状态                 |
| `set_agent_runtime_sandbox_enabled` | `{enabled: boolean}`                                        | 保存后的沙箱开关及就绪状态         |
| `initialize_agent_runtime_sandbox`  | `{}`                                                        | 初始化后的沙箱开关及就绪状态       |

沙箱开关保存到 Server 数据目录的 `sandbox.json`，从下一次 Agent 运行生效。Windows 默认关闭沙箱，macOS/Linux 默认开启。开启开关不会自动安装；Windows 用户按需主动初始化，关闭时无需配置隔离账户。返回值中的 `enabled` 表示用户选择，与依赖是否就绪分开；`state` 为 `ready`、`setup-required`、`unavailable` 或 `disabled`。详见[程序执行与沙箱](security/execution.md)。

读取返回的记录包含 `createdAt`、`updatedAt` 等元数据，保存时只传输入契约中的字段。Server 拒绝未知字段和错误类型；删除不存在的智能体成功返回当前配置。

`discover_provider_models` 使用提交的连接草稿获取模型列表，不读取或保存模型设置。当前支持 OpenAI Completions、Responses、OpenRouter、Anthropic Messages 和 Google Generative AI 格式；不支持的格式或请求失败时，可手动添加模型。

模型列表除 `modelId`、`modelName` 外，还可返回 `limits`、部分 `capabilities` 及思考等级值 `thinking.levels`。这些字段仅包含接口明确返回的信息，编辑器在添加时按字段补齐基础预设，并保留已有模型的用户配置。不同协议的映射规则见[模型配置与预设](models.md#获取模型时的能力信息)。

模型保存示例：

```json
{
  "input": {
    "providers": [
      {
        "name": "本地模型",
        "provider": "custom",
        "apiFormat": "openai-completions",
        "apiEndpoint": "http://127.0.0.1:11434/v1",
        "apiKey": null,
        "isDefault": true,
        "models": [
          {
            "modelId": "example-model",
            "modelName": "示例模型",
            "isOneMillionContext": false,
            "thinking": null
          }
        ]
      }
    ]
  }
}
```

所有已添加模型均可用，不再配置启用状态。Provider 和模型可传 `id`；返回的模型包含 `providerId`。`thinking` 保留原始 JSON 配置，不限制为固定思考等级列表。模型 API Format 与供应商标识的支持范围仍由 Runtime 决定。

## 外观偏好

`user_preferences` 表中键名为 `appearance` 的记录保存[外观配置](../architecture/design-system.md#设置与全局保存)。首次读取没有记录时返回 `null`，工作台可以用 `ifAbsent: true` 导入旧版本机偏好。若其他窗口已先写入，服务端会返回已有记录。日常应用样式和恢复默认都使用普通保存，恢复默认会保留一条明确的默认记录，防止其他窗口再次导入旧设置。

服务端通过 `design-system/contracts/appearance` 与前端共用外观预设、字段校验和规范化逻辑。例如，保存海蓝预设、跟随系统明暗并使用 6 px 圆角时，请求体为

```json
{
  "input": {
    "version": 1,
    "preset": "ocean",
    "scheme": "system",
    "overrides": { "radius": 6 }
  }
}
```

服务端拒绝未知字段、越界数值和任意 CSS。写入前去除与预设相同的覆盖值。内容变化并提交后，服务端向已连接的工作台发布 `appearance_settings_changed`，事件数据和命令结果均为 `{settings, updatedAt}`。`updatedAt` 是单调递增的毫秒时间戳，供窗口忽略延迟到达的旧结果。重复保存相同配置不会更新记录或产生事件。该接口只处理外观，不接受任意偏好键名。

## 智能体定义与聊天引用

系统在 `agent-templates.ts` 中维护智能体配置库，当前有 16 个配置，包含办公、写作、研究、产品、设计、研发与客户支持等用途。指令参考相关智能体职责和工作方法，由应用维护，无需安装外部技能。`get_agent_templates` 返回完整配置及参考链接；配置以 `template:` 为 ID 前缀，不属于聊天可选择的智能体。

系统配置使用按用途设计的 16 个智能体头像，资源位于客户端 `assets/avatars/agents`，以 256 × 256 WebP 提供，详见 [智能体头像](../architecture/agent-avatars.md)。新建智能体默认使用 `agent-office`；头像选择器优先展示智能体头像，猫咪头像作为可选项保留。已有头像 ID 不自动重写，从系统配置重置后使用当前系统头像。

应用不默认添加智能体。“我的智能体”初始为空；侧边主菜单的“智能体”入口位于“技能”上方，页面路由为 `/agents`，客户端页面目录为 `workbench/pages/agents`。页面的“配置库”展示系统配置，可搜索、按分类筛选和查看完整指令。点击“添加”会复制配置到“我的智能体”，同一系统配置的重复添加返回已有记录且保留其修改。已添加的配置显示“已添加”，详情不提供编辑入口；编辑从“我的智能体”进入。“新建”直接创建空白配置。

编辑弹窗分为“基本信息”“知识库”和“技能与工具”三个页签，切换页签时保留草稿。适用场景和示例任务可以逐条编辑，也可以按行粘贴。分类选择器汇总系统配置库和已保存智能体中的分类，并提供“自定义”。用户可以搜索已有分类，或输入新名称后直接添加并选中；新分类随智能体一起保存，后续创建或编辑时可以再次选择。

从配置库添加的智能体保存 `templateId`，编辑时由服务端保留，客户端不得传入或修改；自行创建的记录该字段为 `null`。在编辑弹窗的更多操作中选择“重置为模板”后，当前系统配置会替换草稿中的名称、头像、指令、示例与能力绑定。点击“保存”后生效，记录 ID 和创建时间保持不变。重置只适用于从系统配置库添加的记录，修改和删除用户记录均不影响系统配置库。聊天的模型菜单、`/` 与 `+` 都只读取“我的智能体”，展示为统一列表，默认不选中。

自定义定义必须包含 `name`、`avatar`、`category` 和 `instructions`。可选 `summary` 为列表介绍，不充当工作指令；`useCases`、`starterPrompts`、`skillKeys`、`toolNames`、`knowledgeCollectionIds` 均为字符串数组，缺省为空。能力绑定只使用当前可用的资源：技能自动加入本次指令，知识库额外参与检索，非空工具列表限制本次可用工具且不能扩大场景权限；工具为空则沿用聊天工具。

聊天只保留模型菜单中的智能体选项，外层显示“智能体 · 模型”。输入 `/` 或点击 `+` 可插入 `{type:"agent-reference", agentId, name}`；每次请求至多引用一个智能体，该引用优先于会话选择且不会更改会话配置。删除引用或发送下一条普通消息后，恢复会话选择。名称仅用于展示，工作指令始终通过 ID 从当前目录读取；失效引用会拒绝执行。

## 保留的业务规则

- 记录 ID 沿用 32 位紧凑 UUID v7。缺少 ID 或传入旧格式 ID 时生成新 ID；有效 ID 的自定义智能体保存执行更新并保留创建时间。
- 名称及可选文本去除首尾空白，模型的可选空文本存为 `null`；智能体介绍存为空字符串。
- 模型配置为全量替换。第一个标记默认的 Provider 成为默认项；没有标记时选第一项。空列表会清空模型配置。
- Provider 删除级联删除模型；同一个 Provider 下不允许重复 `modelId`。所有替换写入处于同一个事务，任何约束错误都会恢复原数据。

## 存储与错误处理

配置默认使用 `~/.mewvis/config.db`，也可通过 `MEWVIS_SERVER_DATA_DIR` 指定根目录。外观、模型、智能体、工作区、技能和知识库服务连接设置共用同一份数据库；桌面与 Web 共用该数据目录。旧故事登记表为历史数据保留。

配置库当前为 schema v32，新增 `user_preferences(key, value_json, updated_at)` 表，不设置 Node 专属 `application_id`。v26 用 `agent_definitions` 保存“我的智能体”的完整定义，配置来源 ID 保存在定义 JSON 中；系统配置库从服务端读取，不自动写入用户数据。旧 `ai_agents` 表直接删除，旧角色不兼容、不迁移，原 `get_ai_agent_settings`、`save_ai_agent`、`delete_ai_agent` 命令已移除。旧会话中失效的角色选择会清空，聊天记录仍保留。

历史 v4–v25 升级规则仍用于模型等保留配置；v27 移除模型启用字段，保留全部模型及其上下文、思考等级配置，原先停用的模型也直接可用。为兼容历史数据库，原 `collaboration_workflows` 表及已有数据继续保留，但宿主不再读写，旧流程不迁移到插件。数据库升级与版本写入在同一事务内完成，失败会整体回滚。更高版本、不兼容或损坏库保留原文件，通过状态接口报告初始化错误，不自动删库重建。

API Key 存入 SQLite，并由受认证的模型读取接口返回。支持 POSIX 权限的平台上，配置文件权限为 0600，新建数据目录为 0700。配置错误响应不包含 SQL、参数或凭据。

- `404 AGENT_NOT_FOUND`：重置时指定的智能体已删除。
- `400 INVALID_ARGUMENT`：输入字段、类型或必填内容不合法。
- `409 SETTINGS_CONFLICT`：重复记录等约束冲突，写入已回滚。
- `503 SETTINGS_BUSY`：配置库被其他连接占用，请稍后重试；锁等待上限为 100 毫秒。
- `500 SETTINGS_STORAGE_ERROR`：其他配置读写错误。

当前配置读写为同步、小规模操作，HTTP 请求仍受 1 MiB 限制。v31 将知识库连接设置存入 `knowledge_service_settings`，移除旧库的业务表和智能体旧绑定。索引由独立的[知识库服务](../architecture/knowledge-service.md)维护。

这些接口只管理配置记录。桌面与 Web 已统一使用 Node，任务仍显式提交 `runtimeModel` 与智能体工作指令。[工作区登记接口](server-workspaces.md)以及[技能、知识库和应用接口](server-interfaces.md)由同一后端提供。
