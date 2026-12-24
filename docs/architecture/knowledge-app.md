# 知识库整页应用

宿主工作台、聊天和智能体共享同一知识库服务。[知识库与检索](rag.md)介绍了选库、授权和回看引用的操作。以下三个包位于 `packages/knowledge`。

| 包 | 职责 |
| --- | --- |
| [sdk](knowledge-sdk.md) | 定义连接参数、服务商描述和业务接口，提供客户端 |
| [service](knowledge-service.md) | 提供内置和外部实现，负责解析、检索、授权和可选 HTTP 服务 |
| app | 提供完整的知识库页面与独立网页入口 |

## 在宿主中连接

打开「知识库」进入 `#/knowledge`。首次使用时点击「启动服务」即可按默认端口 `4318` 在本机运行。通过「启动选项」修改端口或开启「随应用启动」。连接已有服务时点击「输入地址」。未连接时点击欢迎页的「体验示例知识库」。已连接时点击右下角状态栏的「体验示例」。关闭示例即可回到原来的页面。

示例内含 12 篇虚构的团队文档。点击预设问题或输入关键词，按相关性查看匹配文档和原文高亮。试搜「灰度发布」比较多个出处，搜「KB-403」定位错误码，搜「今天天气怎么样？」查看无结果状态。清空搜索可浏览全部文档。

示例在浏览器内复用内置服务的分词和关键词筛选规则，用 BM25 排序。它不访问已配置的供应商，也不调用向量模型。关闭弹窗后，搜索内容和选中的文档会重置。

| 连接方式 | 保存后 | 宿主退出时 |
| --- | --- | --- |
| 已有服务 | 前端 SDK 连接本地或远程服务，下次打开「知识库」时自动连接 | 释放客户端，服务继续运行 |
| 本地托管 | 「仅保存」写入配置，「保存并启动」同时启动本地进程 | 释放客户端并关闭由当前宿主启动的子进程 |

### 已有服务

在服务端允许新页面显示的宿主来源。以宿主 Web 地址 `http://127.0.0.1:1420` 为例，下面的命令允许宿主通过 SDK 直连。

```bash
pnpm start:knowledge --port 4317 --client-origin http://127.0.0.1:1420
```

在「已有服务」填写 `http://127.0.0.1:4317` 及可选访问令牌。「测试连接」使用临时 SDK 客户端，不改动当前连接。远程部署填写浏览器可访问的服务根地址，优先使用 HTTPS。非回环监听需配置令牌和固定供应商连接，管理权限由服务决定。

宿主把服务地址和加密后的访问令牌保存在宿主配置库，首次保存令牌时在宿主数据根目录生成 `knowledge-client.key`。更换地址需要重新输入令牌。切换到本地托管或确认停用会清除原连接设置。

### 本地托管

本地托管默认监听 `127.0.0.1:4318`，独立启动默认监听 `127.0.0.1:4317`。原先保存的端口 `0` 按 `4318` 读取，已指定的固定端口保持不变。可在「服务设置」中指定 1 至 65535 的整数端口。端口被占用时启动会失败，宿主会提示更换端口，保留已有进程。

「随应用启动」默认关闭，只影响下一次启动。用户可以随时启动、停止或重启服务。修改运行中的端口会重启进程。切换到已有服务、停用连接或退出宿主时，宿主只关闭自己创建的子进程。父进程意外断开时子进程也会退出。

宿主后端负责连接设置、凭证和进程控制。每个托管进程为宿主前端使用独立的临时令牌。服务在宿主数据根目录下的 `knowledge/` 中自行维护供应商配置。默认数据根目录是 `~/.mewvis`。停用连接会保留供应商配置和知识库数据。

### 宿主页面

宿主工作台的路由是 `knowledge`，对应 `apps/client/src/workbench/pages/knowledge/index.tsx`。页面订阅宿主的共享连接，根据连接状态切换内容，地址保持不变。

- 已连接时，底部显示服务状态。点击「服务设置」打开弹窗，可查看地址、修改配置、管理托管进程或停用连接。关闭弹窗后仍可继续阅读。服务提供独立网页时才显示「在浏览器打开」。
- 本地托管服务已停止时，页面提供「启动服务」和「服务设置」。连接失败或认证失效时，可以重试或修改设置。
- 确认停用后回到首次配置页面。知识库数据和供应商配置会保留。

当前工作台使用下方的共享组件。宿主也可以在页面入口换成自行实现的工作台，继续使用同一个 SDK 实例调用目录、上传和检索等接口。宿主后端只管理服务连接配置和进程。

即使服务用 `--headless` 启动，宿主也能显示完整工作台。提供独立网页的服务还可从「服务设置」选择「在浏览器打开」。网页自行认证，地址中不携带令牌。

### 宿主共享连接

`apps/client/src/knowledge` 管理当前窗口的 SDK 服务连接。首次订阅或主动获取客户端时，模块会读取已保存的服务状态并连接可用的服务。并发调用共用同一次连接，切换宿主路由只取消对应页面的订阅。打开页面或读取客户端都不会自动启动已停止的托管进程。

React 页面使用 `useKnowledgeConnection()` 订阅状态。普通 TypeScript 代码可以直接调用 `getKnowledgeClient()`，无需先进入「知识库」。

```ts
import { getKnowledgeClient } from "@/knowledge";

async function listAvailableBases() {
  const client = await getKnowledgeClient();
  return client.bases.list();
}
```

服务未配置、已停止或连接失败时，`getKnowledgeClient()` 会拒绝请求。业务模块在每次操作前获取当前客户端，避免长期持有旧实例。共享客户端由宿主统一关闭。通过 `client.open(id)` 单独打开的供应商连接由调用方关闭。

宿主持续监听服务变化。切换或重启服务时，即使端口不变，也会根据新的会话 ID 重连。仅修改「随应用启动」会保留当前连接。停止、停用、认证失效或窗口退出时，宿主会释放共享客户端。「随应用启动」由宿主后端独立执行。

## 嵌入页面

宿主工作台与独立网页都直接引用 `@mewvis/knowledge-app`。组件唯一的属性 `knowledge` 接收 [SDK](knowledge-sdk.md) 的 `Knowledge.connect` 返回值。可以在整页或有明确高度的容器内使用。

```tsx
import { KnowledgeApp } from "@mewvis/knowledge-app";
import type { KnowledgeWorkspace } from "@mewvis/knowledge-sdk";

function Workspace({ client }: { client: KnowledgeWorkspace }) {
  return <KnowledgeApp knowledge={client} />;
}
```

- 宿主页面通过 `@/knowledge` 的 `useKnowledgeConnection()` 取得已连接的实例。其他应用可以自行管理实例。
- 独立网页由 `app/standalone/main.tsx` 启动，调用 `Knowledge.connect` 连接当前网页来源 `location.origin`。需要认证时由网页收集令牌。
- 调用方管理服务连接的创建、重新认证和关闭。组件内部的 `useProviderConnections()` 优先打开上次使用的供应商连接，找不到时使用列表中的首个连接。切换或卸载时释放自己打开的业务客户端。是否允许管理供应商由服务返回的 `canManage` 决定。没有连接且允许管理时，页面直接显示供应商配置表单。

页面在浏览器中记录所选知识库和文档导航状态。禁用本地存储时仍可使用。服务端保存供应商配置。

不同端口属于不同来源。`--client-origin` 允许指定来源的浏览器通过 SDK 访问 API，`--frame-origin` 仅控制 iframe 网页嵌入。宿主挂载 React 组件只需 API 授权。默认都关闭。每个参数可以重复指定，必须填写含协议和端口的完整来源，不接受通配符、路径或查询参数。

`KnowledgeApp` 入口会引入页面样式。宿主加载 `design-system/theme.css` 后，设计系统会声明自身的 Tailwind 扫描范围。宿主无需通过 `@source` 扫描知识库包的内部目录。

组件通过 Vite 的资源导入加载 PDF.js Worker、字符映射和字体，宿主无需注册知识库插件或配置静态资源路径。

## 启动

要求 Node.js 22.13 或更高版本。先在仓库根目录安装依赖并构建：

```bash
pnpm install
pnpm build:knowledge
pnpm start:knowledge --port 4317
```

默认访问 `http://127.0.0.1:4317`，API 为 `POST /api/knowledge`。不带供应商参数也能启动，首次进入页面选择供应商。使用内置 SQLite 时需手动输入已有专用目录的绝对路径，其中存放 `knowledge.sqlite`、SQLite 的伴随文件及默认的 `originals/` 原件目录。旧格式数据库会被明确拒绝，不迁移或删除旧数据；升级试用时请指定新目录。

```bash
# 只提供 API，不托管网页
pnpm start:knowledge --data /absolute/path/to/knowledge --headless

# 空数据空间中创建少量真实示例资料
pnpm start:knowledge --data /absolute/path/to/demo-knowledge --demo

# 从 JSON 加载服务与 Embedding 配置
pnpm start:knowledge --config /absolute/path/to/knowledge.json --port 4319
```

使用 `--config` 指定固定连接。固定模式默认禁止修改连接记录，本机可加 `--config-dir` 同时启用连接管理。只有一个已注册服务商支持按目录启动时，也可以用 `--data` 代替 `--config`。配置文件结构见[服务配置](knowledge-service.md)，SQLite 目录按配置文件所在目录解析。独立 CLI 的 `credentialRef` 从同名环境变量解析，不写入数据库。`--demo` 只对没有知识库的数据空间生效。

完整应用和纯服务模式共用相同数据与生命周期。SIGINT/SIGTERM 会停止 HTTP 请求并关闭服务；未发布任务遵循[恢复机制](knowledge-service.md)。

## 供应商连接

首次配置时，选择供应商并填写连接名称和必填项。分块大小、文件解析及导入限制等选项放在「高级设置」。保存连接后自动查找已有知识库。连接下没有库且有创建权限时，输入库名并点击「创建并进入」。之后可在「知识库管理」中添加连接，或通过「连接设置」编辑、移除当前浏览的连接。

- 需要临时体验时，使用欢迎页或右下角状态栏中的示例入口。示例不会创建供应商连接，也不会进入 SDK 目录、会话或智能体的可选列表。
- 要验证转发，在另一个终端用独立空目录启动第二个实例。执行 `pnpm start:knowledge --data /absolute/path/to/second --port 4319 --headless --demo`，将完整地址 `http://127.0.0.1:4319/api/knowledge` 填入服务地址。先测试，再保存并连接。测试依次检查服务描述、探测状态和读取一条目录记录，检索结果另在工作台验证。
- 从服务端读取内置、标准协议、HTTP 检索、WeKnora 等服务商和表单字段。保存后的连接由服务分配 ID，编辑时保持 ID 不变。留空密钥可沿用旧值，更换服务地址需要重新输入密钥。删除连接只移除配置。
- 内置知识库使用服务所在电脑上已有、可读写的专用目录。点击「选择目录」或手动输入绝对路径。选择目录、测试连接和保存配置都不会创建业务文件。点击「保存并连接」后，页面会打开新连接，首次打开时初始化数据库。目录中已有文件不会自动导入。不同端口可共用配置库，同一内置数据目录同时只能由一个服务实例打开。需要并行独立管理时可指定不同的 `--config-dir` 和不同的数据目录。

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

内置服务可使用 `{"provider":"builtin","config":{"directory":"./data"}}`。服务、客户端及同协议上游须使用 v2。已废弃旧的 `backend` 启动配置。仅内置服务可以使用 `--demo` 写入样本。

连接管理端点 `POST /api/knowledge/connections` 使用独立应用的认证，业务请求不能指定任意上游地址或环境变量名。本机回环监听的网页和纯 API 模式均可管理配置。指定受限身份或额外 Host、Origin 时只提供管理员指定的固定连接。网页只接受回环 HTTP 或 HTTPS 地址，禁止内嵌凭据、查询参数和重定向。只支持一层同协议转发。受限部署可由管理员使用启动配置指定固定服务。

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
- 检索上限默认 5 条，HTTP 请求默认超时 30 秒，响应上限 16 MiB，不跟随重定向。探测向同一地址发送 `HEAD`，收到 405 或 501 时报告降级，仍可尝试检索。
- `--list-providers` 列出当前 CLI 可用的全部服务商。新增协议的方法见[注册与配置适配器](knowledge-service.md#注册与配置适配器)。

## 网页流程

- 点击左上角的库名或「管理知识库」打开管理弹窗。可按名称或描述筛选当前连接下已加载的库。「跨连接查找」按连接分组列出结果，可区分不同连接中的同名库。
- 在管理弹窗中切换连接时，工作台仍保留原文、阅读位置和检索内容。浏览其他连接会临时打开独立的 SDK 客户端，离开时释放。点击库名才切换到对应的连接和知识库。
- 新建、编辑、导入和确认操作均在管理弹窗上方打开。按 Esc 逐层返回，关闭子窗口后保留列表和筛选词。新建使用当前浏览的连接，行内导入使用该行所属连接和知识库。
- 左侧文档列表可以收起。选择文档后可查看正文、片段和原件，在文档操作菜单中下载、替换、重新解析或删除文档。
- 「任务」面板在宽窗口与正文并排，在窄窗口从右侧展开。面板将已加载的进行中任务置顶，显示已知的进度并按权限提供取消操作。其余任务按本地日期分组，最新提交的排在前面。点击任务行可查看逐文档结果、失败原因并复制任务 ID。
- 「查看原件」在知识库工作区内展开，按原始文件类型显示。Markdown 默认渲染排版，可切换源码，图片只显示说明或可手动打开的外链。PDF 支持翻页、缩放和重置，TXT 保留原始换行。切换视图不改变下载的文件内容，按 Esc 返回原来的阅读位置。
- 空库可直接拖入首份文件或粘贴文本。根据服务能力提供相应的导入方式，点击「使用示例文档」只预填文本，提交后才写入。导入默认跳过重复资料，可在「更多选项」中调整。支持预览的服务会在文件上传后展示解析结果。粘贴文本时可点击「预览正文」展开预览。
- 左侧「筛选文档名」只过滤已加载的文档。点击阅读区顶部的「检索知识库」，或按 ⌘ K / Ctrl + K 打开检索窗口。输入时可直接打开匹配的文档，按回车检索整个知识库的正文，不受左侧筛选影响。
- 检索结果可按来源筛选。可定位的结果与聊天引用共用段落选择逻辑，预览、行号和原文高亮指向同一处。只有文档修订、文本与 Unicode 码点范围匹配时才高亮。「复制」仍复制完整检索片段，在「片段」页手动定位也保留整段。按 Esc 关闭窗口，再次打开时保留查询和来源筛选。
- 仅开放检索的知识库直接进入「知识库检索」。页面展示服务返回的片段和位置，支持按来源筛选、复制片段和清空检索。没有文档访问权限时不请求文档列表或全文。

共享页面在浏览器中记住上次选择的供应商连接、知识库及文档导航状态。偏好记录只包含标识和开关，不保存访问令牌或目录路径。内置任务由服务持久化，刷新网页后仍可查看。自定义服务可按需提供任务查询、取消或列表。

内置解析器支持可提取文字的 PDF 及 UTF-8 TXT/Markdown，不读取 `source.uri`，不上传本机路径。文件使用原始字节的 SHA-256，粘贴文本使用文本的 SHA-256 作为重复标识；同名不同内容不会自动覆盖。替换已有文档应从文档的「替换文档」入口操作，沿用该文档的稳定标识。

内置服务在独立应用中默认将原件保存在 `<data>/originals`，也可在配置中显式指定本地 `attachmentStorage` 目录。标准文本、分页映射和索引保存在 SQLite。PDF 在独立工作线程中逐页解析，片段不跨页，检索证据保留页码与 Unicode 码点范围。

内置服务默认单文件上限 32 MiB，每批文件总量 64 MiB；PDF 上限 500 页、200 万字、30 秒。受密码保护、损坏、无可提取文字的 PDF 会给出具体提示；部分空白或扫描页会在预览中警告。内置 OCR、DOCX 等解析器、MongoDB 及第三方存储仅保留扩展入口，未实现时返回明确错误。附件生命周期见[原始附件存储](knowledge-attachments.md)。

## HTTP 与认证

HTTP 入口位于 `@mewvis/knowledge-service/server`。调用方使用 `createKnowledgeHttpServer({ resolveTransport })` 为每个请求返回授权后的 Transport；认证失败返回 `null`。身份和范围不能来自 RPC 业务参数。

独立应用默认只监听回环地址。使用 `--host 0.0.0.0` 等非回环地址时，必须通过 `KNOWLEDGE_API_TOKEN` 配置访问令牌。网页在连接界面输入现有令牌，仅保存在当前页面内存。外部部署由反向代理提供 HTTPS。

HTTP 层校验协议、UTF-8 JSON、请求体大小、Host 与 Origin，并设置请求期限。默认请求上限 16 MiB、期限 60 秒；超时的写操作可能已提交，应查看任务后再决定是否重试。服务不会自动重试写操作。

默认只允许实际监听地址与本机别名的 Host/Origin；反向代理需要在程序装配中显式传入 `allowedHosts` 和 `allowedOrigins`。若需跨域 SDK 调用，还要单独配置 `clientOrigins`。`/healthz` 只表示 HTTP 进程可用，业务状态通过 `service.probe` 获取。

静态托管只读取网页入口和 `assets` 文件；不托管数据目录。静态页面与健康检查不要求令牌，所有 RPC、文件传输和解析请求均经过认证。页面通过 CSP 限制允许嵌入的来源。

原件传输按授权选择通道。`host` 使用 `PUT / GET /api/knowledge/files`，通过 `x-knowledge-transfer` 携带短期授权。`http` 使用签名地址直传，须在启动配置中指定 [transferOrigins](knowledge-attachments.md#字节传输与发布)。独立网页会将这些来源加入 CSP 的 `connect-src`。网页临时连接不能自行增加直传来源。旧的 `POST /api/knowledge/parse` 已移除。

## 验证

```bash
pnpm test:knowledge
```

包含 SDK、SQLite 服务、HTTP 回环调用、鉴权范围、请求限制、静态资源边界、启动模式、数据重启恢复，以及原文定位与文件身份校验。浏览器交互和视觉检查结果保存在 `packages/knowledge/app/design-qa.md`。
