# 知识库整页应用

`packages/knowledge` 下有三个包。Mewvis 当前工作台、聊天和智能体仍使用原有[目录知识库](rag.md)，本次重构不接入宿主。

| 包 | 职责 |
| --- | --- |
| [sdk](knowledge-sdk.md) | 定义连接参数、服务商描述和业务接口，提供客户端 |
| [service](knowledge-service.md) | 提供内置和外部实现，负责解析、检索、授权和可选 HTTP 服务 |
| app | 提供完整的知识库页面与独立网页入口 |

## 嵌入页面

`@mewvis/knowledge-app` 只导出整页组件 `KnowledgeApp` 及其类型。宿主在 `storage` 中将自己的记录映射为 `ConnectionProfile`，可自行选择数据库或其他存储方式。需要完全自定义交互时可直接使用 SDK。

- `app/index.tsx` 定义公开参数和整页入口，加载样式，处理初始化、连接失败与重试。
- `app/connections.ts` 负责读取配置、获取连接、切换和释放资源。
- `app/App.tsx` 使用已准备好的连接和操作函数，组织导航、工作台、管理页面、任务中心和服务连接对话框。
- `app/standalone/main.tsx` 负责独立运行时的登录与 DOM 挂载。嵌入时由宿主挂载 `KnowledgeApp`。

```tsx
import { KnowledgeApp, type KnowledgeAppStorage } from "@mewvis/knowledge-app";

const storage: KnowledgeAppStorage = {
  list: () => repository.listConnections(),
  save: profile => repository.upsertConnection(profile),
  remove: id => repository.deleteConnection(id),
};

<KnowledgeApp storage={storage} sdk={sdk} initialConnectionId="team" />;
```

| 属性 | 约定 |
| --- | --- |
| `storage` | 必传。三个异步方法仅管理连接记录，保存与移除完成后重新读取列表 |
| `sdk` | 默认使用 SDK 的标准 HTTP 实现。传入已装配好的 SDK 可切换可用服务商 |
| `initialConnectionId` | 默认打开列表首项，无记录时进入连接管理 |
| `acquire(profile)` | 可选。返回 `Promise<{ client, release? }>`，用于复用宿主连接 |
| `manageConnections` | 默认开启。固定服务可关闭连接管理 |
| `preferences` | 可选的页面偏好读写对象，仅需 `getItem` 和 `setItem` |
| `onUnauthenticated` | 可选的重新认证回调 |

连接记录包含 `id`、`name`、`provider`、`config` 和可选的 `readOnly`。新增时页面生成 ID，编辑时保留 ID。保存并切换前会先打开连接并读取能力。连接失败时保留当前页面。列表、文档、原件、任务和检索都通过 SDK 读取。

宿主在初始化时已经连接的场景可以传入 `acquire={async profile => ({ client: await pool.get(profile.id) })}`。页面切换、卸载时只调用返回的 `release`，省略它时由宿主自行关闭。未传入 `acquire` 时由 App 打开和关闭连接。建议让 `storage`、`sdk` 和回调引用在组件生命周期内保持稳定。

嵌入构建需支持 React、CSS 和 Vite 的 `?url` 资源导入。示例见 `app/standalone`。独立构建会将 PDF.js 字符映射和字体复制到 `/assets/pdf-cmaps/` 和 `/assets/pdf-fonts/`，嵌入页面也需要提供这些资源。页面样式由包入口引入，主题与 Tailwind 扫描配置参考 `standalone/styles.css`。

## 启动

要求 Node.js 22.13 或更高版本。先在仓库根目录安装依赖并构建：

```bash
pnpm install
pnpm build:knowledge
pnpm start:knowledge --data /absolute/path/to/knowledge
```

默认访问 `http://127.0.0.1:4317`，API 为 `POST /api/knowledge`。使用内置 SQLite 时需显式提供数据目录，其中存放 `knowledge.sqlite`、SQLite 的伴随文件及默认的 `originals/` 原件目录。旧格式数据库会被明确拒绝，不迁移或删除旧数据；升级试用时请指定新目录。

```bash
# 只提供 API，不托管网页
pnpm start:knowledge --data /absolute/path/to/knowledge --headless

# 空数据空间中创建少量真实示例资料
pnpm start:knowledge --data /absolute/path/to/demo-knowledge --demo

# 从 JSON 加载服务与 Embedding 配置
pnpm start:knowledge --config /absolute/path/to/knowledge.json --port 4318
```

`--data` 和 `--config` 二选一。配置文件结构见[服务配置](knowledge-service.md)，SQLite 目录按配置文件所在目录解析。独立 CLI 的 `credentialRef` 从同名环境变量解析，不写入数据库。`--demo` 只对没有知识库的数据空间生效。

完整应用和纯服务模式共用相同数据与生命周期。SIGINT/SIGTERM 会停止 HTTP 请求并关闭服务；未发布任务遵循[恢复机制](knowledge-service.md)。

## 服务连接

在本机启动独立网页，点击工具栏的「默认服务」或左侧齿轮打开「服务连接」。一次只使用一个连接。切换连接会清空问题、命中、打开的文档和任务视图，已提交的任务继续在原服务执行。

- 选择「只读示例」，试搜「出差怎么报销」。该服务仅有目录与检索，返回证据和页码，不提供文档列表、附件或任务。输入没有匹配的词可检查空结果。
- 要验证转发，在另一个终端用独立空目录启动第二个实例。执行 `pnpm start:knowledge --data /absolute/path/to/second --port 4318 --headless --demo`，将完整地址 `http://127.0.0.1:4318/api/knowledge` 填入服务地址。先测试，再保存并切换。测试依次检查服务描述、探测状态和读取一条目录记录，检索结果另在工作台验证。
- 独立网页按服务商描述生成表单，只将非敏感字段保存到浏览器。标记为 `writeOnly` 的令牌和 API Key 仅保留在页面及服务会话内存，刷新后需重新输入。切换时关闭旧会话，空闲一小时后过期。刷新返回启动时的默认服务。长期固定连接可以写入启动配置，引用服务端环境变量。

服务商列表由独立服务返回。网页可选择标准服务、只读示例、HTTP 检索或 WeKnora。添加自定义服务商需要声明配置字段并明确允许浏览器连接。内置数据库路径由启动参数指定，网页无法直接打开任意本地目录。

同协议转发可以采用以下启动配置。

```json
{
  "provider": "mewvis",
  "config": {
    "endpoint": "https://knowledge.example.com/api/knowledge",
    "credentialRef": "TEAM_KNOWLEDGE_TOKEN"
  }
}
```

仅需只读示例时，使用 `{"provider":"mock","config":{}}`。内置服务可使用 `{"provider":"builtin","config":{"directory":"./data"}}`。服务、客户端及同协议上游须使用 v2。已废弃旧的 `backend` 启动配置。仅内置服务可以使用 `--demo` 写入样本。

连接管理端点 `POST /api/knowledge/connections` 使用独立应用的认证，业务请求不能指定任意上游地址或环境变量名。CLI 仅在本机回环监听的完整网页模式开放动态连接。程序化启动需显式传入 `manageConnections: true`，指定受限身份或额外 Host、Origin 时仍关闭。网页只接受回环 HTTP 或 HTTPS 地址，禁止内嵌凭据、查询参数和重定向。只支持一层同协议转发。受限部署可由管理员使用启动配置指定固定服务。

## 配置已有检索接口

独立服务内置的只读适配器 `http-search` 可连接单个 HTTP JSON 接口。仓库中的 `packages/knowledge/app/examples/http-search.json` 是一份可复制的示例，使用前请替换服务地址、资料库标识和字段名。

```sh
pnpm build:knowledge
pnpm start:knowledge --list-providers
pnpm start:knowledge --config "$PWD/packages/knowledge/app/examples/http-search.json" --headless
```

```json
{
  "provider": "http-search",
  "config": {
    "endpoint": "http://127.0.0.1:8080/ask",
    "serviceId": "team-handbook",
    "baseId": "team",
    "baseName": "团队手册",
    "maxResults": 5,
    "timeoutMs": 10000,
    "fields": { "query": "question", "limit": "k", "title": "name", "text": "excerpt" }
  }
}
```

示例按 `POST /ask` 发送 `{"question":"如何报销","k":5}`，接受 `[{"name":"差旅制度","excerpt":"请在七天内提交申请。"}]` 或 `{"hits":[...]}`。返回顺序与上游保持一致，只映射标题和正文。服务提供探测、目录和自动检索，文件入库和任务查询可使用[自定义适配器](knowledge-service.md#接入原始文件和查询接口)。

- `endpoint` 为完整 HTTP(S) 地址，不包含账号、密码、查询参数和片段。需要 Bearer 认证时在 `config` 中增加 `"credentialRef": "TEAM_SEARCH_TOKEN"`，由服务端读取对应的凭据。生产远端请使用 HTTPS。
- `serviceId`、`baseId` 和 `baseName` 必填。省略 `fields` 时请求字段为 `query` 和 `limit`，结果字段为 `title` 和 `text`。对象中的数组键默认是 `hits`，可通过 `fields.hits` 改名。字段名按单个 JSON 键读取。
- 检索上限默认 5 条，HTTP 请求默认超时 10 秒，响应上限 16 MiB，不跟随重定向。探测向同一地址发送 `HEAD`，收到 405 或 501 时报告降级，仍可尝试检索。
- `--list-providers` 列出当前 CLI 可用的全部服务商。新增协议的方法见[注册与配置适配器](knowledge-service.md#注册与配置适配器)。

## 网页流程

- 工作台：最左侧工具栏控制文档导航，选择知识库和文档，阅读正文或片段，在右侧测试检索。
- 管理知识库：单栏列表、名称搜索、新建、打开、侧滑编辑及更多菜单中的维护操作。
- 导入按当前库提供文件或文本入口。上传后可按能力请求预览，确认时只提交文件引用。没有预览接口的服务仍可在提交后解析。支持移除失败文件、取消未提交资料，并从任务中心查看处理结果。
- 原件：查看 PDF 原始排版并翻页，下载保存的文件，或重新解析原件并替换正文与索引；重新解析失败时保留已有内容。
- 任务：按知识库查看处理进度、逐文档结果、错误信息，并取消未完成任务。
- 检索：只展示服务和当前知识库可用的方式；保留无结果、失败与降级诊断。定位原文会校验文档修订、文本与 Unicode 码点范围，拒绝错误的高亮位置。

独立网页在本机浏览器保存知识库选择与文档导航状态，不保存访问令牌。内置任务由服务持久化，刷新网页后仍可查看。自定义服务可按需提供任务查询、取消或列表。

内置解析器支持可提取文字的 PDF 及 UTF-8 TXT/Markdown，不读取 `source.uri`，不上传本机路径。文件使用原始字节的 SHA-256，粘贴文本使用文本的 SHA-256 作为重复标识；同名不同内容不会自动覆盖。替换已有文档应从文档的「替换文档」入口操作，沿用该文档的稳定标识。

内置服务在独立应用中默认将原件保存在 `<data>/originals`，也可在配置中显式指定本地 `attachmentStorage` 目录。标准文本、分页映射和索引保存在 SQLite。PDF 在独立工作线程中逐页解析，片段不跨页，检索证据保留页码与 Unicode 码点范围。

内置服务默认单文件上限 32 MiB，每批文件总量 64 MiB；PDF 上限 500 页、200 万字、30 秒。受密码保护、损坏、无可提取文字的 PDF 会给出具体提示；部分空白或扫描页会在预览中警告。内置 OCR、DOCX 等解析器、MongoDB 及第三方存储仅保留扩展入口，未实现时返回明确错误。附件生命周期见[原始附件存储](knowledge-attachments.md)。

## HTTP 与认证

HTTP 入口位于 `@mewvis/knowledge-service/server`。调用方使用 `createKnowledgeHttpServer({ resolveTransport })` 为每个请求返回授权后的 Transport；认证失败返回 `null`。身份和范围不能来自 RPC 业务参数。

独立应用默认只监听回环地址。使用 `--host 0.0.0.0` 等非回环地址时，必须通过 `KNOWLEDGE_API_TOKEN` 配置访问令牌。网页在连接界面输入现有令牌，仅保存在当前页面内存。外部部署由反向代理提供 HTTPS。

HTTP 层校验协议、UTF-8 JSON、请求体大小、Host 与 Origin，并设置请求期限。默认请求上限 16 MiB、期限 60 秒；超时的写操作可能已提交，应查看任务后再决定是否重试。服务不会自动重试写操作。

默认只允许实际监听地址与本机别名的 Host/Origin；反向代理需要在程序装配中显式传入 `allowedHosts` 和 `allowedOrigins`。这些选项不启用跨域 CORS；浏览器应通过同源代理接入。`/healthz` 只表示 HTTP 进程可用，业务状态通过 `service.probe` 获取。

静态托管只读取网页入口和 `assets` 文件；不托管数据目录。静态页面与健康检查不要求令牌，所有 RPC、文件传输和解析请求均经过认证。页面设置 CSP，并禁止第三方框架嵌入。

原件传输按授权选择通道。`host` 使用 `PUT / GET /api/knowledge/files`，通过 `x-knowledge-transfer` 携带短期授权。`http` 使用签名地址直传，须在启动配置中指定 [transferOrigins](knowledge-attachments.md#字节传输与发布)。独立网页会将这些来源加入 CSP 的 `connect-src`。网页临时连接不能自行增加直传来源。旧的 `POST /api/knowledge/parse` 已移除。

## 验证

```bash
pnpm test:knowledge
```

包含 SDK、SQLite 服务、HTTP 回环调用、鉴权范围、请求限制、静态资源边界、启动模式、数据重启恢复，以及原文定位与文件身份校验。浏览器交互和视觉检查结果保存在 `packages/knowledge/app/design-qa.md`。
