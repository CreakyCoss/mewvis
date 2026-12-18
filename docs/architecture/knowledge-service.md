# 知识库服务实现

`@mewvis/knowledge-service` 在可信执行环境中装配[知识库 SDK](knowledge-sdk.md)。解析、分块、向量化、索引和排序都由具体实现负责。

## 装配 SDK

```ts
import { createServiceSDK } from "@mewvis/knowledge-service";

const sdk = createServiceSDK();
const providers = sdk.listProviders();
const kb = await sdk.connect({
  provider: "builtin",
  config: { directory: "/absolute/path/to/data" },
});
try {
  const page = await kb.bases.list();
  console.log(page.items);
} finally {
  await kb.close();
}
```

只需在可信入口装配一次。业务代码接收 `sdk` 或已建立的连接，无需引入任何供应商模块。每种服务商声明自己的连接字段，详情可用 `sdk.getProvider(id).configSchema` 查询。

| 服务商 | 连接参数 | 支持范围 |
| --- | --- | --- |
| `builtin` | `directory`，可选 `chunkSize` 和 `chunkOverlap` | SQLite、原件、解析、检索及持久化任务 |
| `mewvis` | `endpoint`，可选 `token` | 标准协议 RPC 及文件转发 |
| `mock` | 空对象 | 只读示例 |
| `http-search` | `endpoint`、`serviceId`、`baseId`、`baseName` 等 | 可映射请求和结果字段的只读接口 |
| `weknora` | `endpoint`、`apiKey`、`baseId`，可选 `allowImport` | 访问一个已有知识库，按需开放文件导入 |

### WeKnora

```ts
const connection = await sdk.connect({
  provider: "weknora",
  config: { endpoint: "https://weknora.example.com/api/v1", apiKey, baseId },
});
try {
  const result = await connection.search({ knowledgeBaseIds: [baseId], query });
  console.log(result.hits);
} finally {
  await connection.close();
}
```

连接使用 `X-API-Key`，限定到指定的知识库。默认只读，打开 `allowImport` 并授予上游写入权限后可以每次上传一份原始文件，并通过 `jobs.get` 查询处理状态。适配器不提供建库、原位替换或本地文档管理。映射依据为 [WeKnora 知识库接口](https://github.com/Tencent/WeKnora/blob/main/website-docs/04-api/02-api-knowledge.md)和[检索客户端](https://github.com/Tencent/WeKnora/blob/main/packages/dsh-weknora/src/client.ts)。仓库测试使用模拟响应，部署前需核对实际服务版本和权限。

## 边界与目录

```text
packages/knowledge/service/
  index.ts               公共入口
  drivers.ts             提供给 SDK 的服务商与连接工厂
  configuration.ts       可信服务启动配置及校验
  registry.ts            已注册适配器、凭据绑定和实例生命周期
  service.ts             按启动配置创建服务
  access.ts              访问范围与操作授权
  providers/
    builtin/             SQLite、原件、解析器、分块、向量化与排序
    remote/              标准协议转发
    mock/                只读示例
    http-search/         HTTP JSON 检索适配器
    weknora/             WeKnora 适配器
    adapter.ts           外部实现的请求范围、响应与附件授权校验
    search.ts            单库检索能力
    ingestion.ts         临时上传和异步任务适配
  server/                HTTP 服务、连接会话、配置文件加载与 CLI
```

按需从 `@mewvis/knowledge-service/server` 调用 `startKnowledgeServer` 启动 HTTP 服务。默认只提供 API，传入 `staticDirectory` 可托管[独立应用](knowledge-app.md)。SQLite 使用 v2 数据库，直接拒绝旧格式。MongoDB 返回 `NOT_SUPPORTED`。

原始附件新增了独立的[存储契约](knowledge-attachments.md)，调用方可以声明本地目录、OSS/S3 或其他适配器。SQLite 已实现本地附件元数据、上传确认、下载授权、引用检查与清理。配置本地 `attachmentStorage` 后提供 7 个附件操作。注入 `fileParser` 后再开放预览、文件入库及重新解析。OSS/S3 与自定义存储保留适配接口并明确返回 `NOT_SUPPORTED`。独立应用默认装配本地原件目录，服务工厂本身仍要求显式配置。

## 选择服务实现

服务启动配置面向部署人员和可信代码，包括目录、存储、向量化与凭据引用。类型和解析器从 `@mewvis/knowledge-service/configuration` 引入。它与业务端调用 `sdk.connect` 用的连接参数分开维护。

| 方式 | 创建入口 | 适用情况 |
| --- | --- | --- |
| 内置 | `createKnowledgeService({ provider: "builtin", storage })` | 本地维护数据库和任务，可注入解析或向量服务 |
| 同协议 | `createKnowledgeService({ provider: "mewvis", endpoint, credentialRef }, { resolveCredential })` | 转发到本机或远端完整 RPC 地址 |
| 只读示例 | `createKnowledgeService({ provider: "mock" })` | 用固定资料测试工作台 |
| 已注册适配器 | `createKnowledgeService({ provider: "adapter", adapter, options }, { adapterRegistry })` | 通过启动配置选择一个已注册的实现 |
| 自定义 | `createKnowledgeService({ provider: "custom", implementation })` | 进程内函数、本机进程或其他协议的服务，由可信代码提供适配 |
| 已有 v2 通道 | `createKnowledgeProviderService({ transport, bytes, close })` | 已经实现 RPC 时直接包装，字节通道与关闭钩子按需提供 |

### 注册与配置适配器

服务启动时按名称选择工厂。默认注册表包含 `weknora` 和 `http-search`，可直接使用[HTTP 检索配置](knowledge-app.md#配置已有检索接口)。`builtin`、`mewvis` 和 `mock` 继续使用独立的 `provider` 配置。

新增私有协议时，在可信服务代码中注册一次。下例假设已有一个 `openCatalog` 客户端，它接受服务地址及可选的取凭据函数，返回符合下文 `KnowledgeSearchSource` 契约的对象。适配器负责检查自己的选项，`create` 每次返回一个新实例。

```ts
import { KnowledgeError } from "@mewvis/knowledge-sdk";
import { startKnowledgeServer } from "@mewvis/knowledge-service/server";
import {
  createKnowledgeAdapterRegistry,
  createKnowledgeSearchProvider,
} from "@mewvis/knowledge-service";

const adapterRegistry = createKnowledgeAdapterRegistry([
  {
    id: "team.catalog",
    name: "团队资料",
    configSchema: {
      type: "object",
      additionalProperties: false,
      required: ["dataset", "endpoint"],
      properties: {
        dataset: { type: "string", minLength: 1 },
        endpoint: { type: "string", format: "uri" },
        apiKey: { type: "string", writeOnly: true },
      },
    },
    async create({ options, endpoint, credential, fetch }) {
      const { dataset } = options;
      if (typeof dataset !== "string" || !dataset.trim()) {
        throw new KnowledgeError({
          code: "INVALID_ARGUMENT",
          message: "请指定资料集。",
        });
      }
      const source = await openCatalog({ dataset, endpoint, credential, fetch });
      return createKnowledgeSearchProvider(source);
    },
  },
]);

await startKnowledgeServer({
  configurationFile: "/etc/mewvis/knowledge.json",
  serviceOptions: { adapterRegistry, resolveCredential },
});
```

对应的配置文件可以写成

```json
{
  "provider": "adapter",
  "adapter": "team.catalog",
  "endpoint": "https://catalog.example.com/search",
  "credentialRef": "catalog-reader",
  "options": { "dataset": "handbook" }
}
```

- 将同一个注册表传给 `createServiceSDK({ adapterRegistry })` 即可在 SDK 发现声明了 `configSchema` 的适配器。动态表单中的 `endpoint` 映射为服务地址，`apiKey` 绑定到凭据读取函数，其他字段进入 `options`。只有明确设置 `allowBrowserConnections: true` 的适配器才在独立网页开放。
- 每个注册表独立保存工厂，`ids` 列出名称，`get(id)` 查找工厂。重名报 `CONFLICT`，未注册报 `NOT_SUPPORTED`，不会创建 SQLite 作为后备。需要随默认 CLI 一起发布的适配器可加入 `registry.ts` 的内置清单并重新构建。
- 工厂只接收已冻结的 `options`、可选的 `endpoint`、`fetch` 和可选的 `credential()`。该函数只解析当前 `credentialRef`，可在发请求前调用以支持凭据轮换。进程内实现可以省略地址和凭据。配置只存非敏感参数，禁止从配置加载脚本。
- 适配器可返回 `createKnowledgeSearchProvider`、`defineKnowledgeProvider` 或实现了 v2 通道的 `KnowledgeProvider`。它们共用授权、范围校验、文件授权与关闭逻辑。工厂在返回前失败时负责清理自身已申请的资源。服务接收实例后负责关闭。
- 切换数据空间时应更新 `serviceId`，避免历史选库指向新数据。同一数据空间重启或轮换凭据时保持 ID 稳定。

### 直接注入实现

若已有服务只接受问题并返回资料，可以只实现探测和查询。下面的 `probeUpstream` 和 `lookup` 由接入方提供，按业务需要调用本机程序或远端服务。适配器提供单个已配置库的目录，并拒绝不支持的过滤和检索模式。

```ts
import {
  createKnowledgeService,
  createKnowledgeSearchProvider,
} from "@mewvis/knowledge-service";

const implementation = createKnowledgeSearchProvider({
  serviceId: "handbook-service",
  base: { id: "team", name: "团队手册" },
  maxResults: 5,
  probe: probeUpstream,
  async search(question, limit, signal) {
    const rows = await lookup(question, { limit, signal });
    return rows.map(row => ({ title: row.title, text: row.excerpt }));
  },
});
const service = await createKnowledgeService({ provider: "custom", implementation });
```

同一个 `configuration: { provider: "custom", implementation }` 也可以交给 `startKnowledgeServer`。每个实现实例由一个服务负责关闭。自定义实现只接受可信代码注入，CLI 配置、连接管理和业务请求均不能加载代码。工作台使用的最小方法集包括 `service.describe`、`service.probe`、`bases.list` 和 `search`。

### 接入原始文件和查询接口

如果已有系统能收文件、查任务和检索，可以给上面的 `createKnowledgeSearchProvider` 增加 `ingestion`。下面假定 `archive` 是接入方自己的客户端。它可以执行本机函数，也可以请求独立服务。示例中的 `toImportJob` 把业务任务映射成 `KnowledgeIngestionJob`，保留任务 ID、状态、时间和进度，库 ID 和任务类型由适配层填入。

```ts
import type { KnowledgeFileIngestion } from "@mewvis/knowledge-service";

const ingestion: KnowledgeFileIngestion = {
  extensions: [".pdf", ".docx"],
  maxImportDocuments: 1,
  async importFiles({ files, duplicatePolicy, replaceDocumentId }, signal) {
    const file = files[0]!;
    const receipt = await archive.index(file.body, {
      fileName: file.fileName,
      mediaType: file.mediaType,
      sha256: file.sha256,
      duplicatePolicy,
      replaceDocumentId,
      signal,
    });
    return toImportJob(receipt);
  },
  async getJob(id, signal) {
    return toImportJob(await archive.status(id, signal));
  },
};
```

- 服务只把校验过大小和 SHA-256 的 `Blob` 交给回调。原件可直接作为 `fetch` 请求体或加入 `FormData`。解析、持久化、重复策略、索引发布和检索顺序由接入方负责。上游不支持的策略应明确拒绝。
- `preview(file, signal)` 和 `cancelJob(id, signal)` 可选。同步完成可省略 `getJob`，此时仅接受终态回执。异步任务必须能查进度。回调返回回执前须把文件移交给执行任务的系统。
- 暂存区按服务实例共享容量，按调用主体隔离引用。默认单件 32 MiB、总暂存和单批各 64 MiB、单批 100 件，最多 256 个暂存项，15 分钟过期。可通过 `maxAttachmentBytes`、`maxStagedBytes`、`maxBatchBytes`、`maxImportDocuments`、`expiryMs` 调小或调大相应限额。
- 导入期间锁定整批文件。收到合法回执后释放引用，未提交文件可删除，上传可中止，过期和关闭也会回收。临时引用不跨重启，不能用来长期下载或重新解析。该适配器不声明幂等支持。超时后应先确认上游是否已接收任务。
- 业务方可通过 SDK 直接调用。无需配置 SQLite、内置解析器或 Embedding。完整接入样例见 `packages/knowledge/app/test/providers.test.mjs` 中分别调用本机函数和独立 HTTP 接口的测试。

### 按业务方法接入多个库

需要管理多个库、文档或原件时，使用 `defineKnowledgeProvider`。每个方法接收对应的 `KnowledgeInput` 并返回 `KnowledgeOutput`，可以同步或异步实现。示例中的 `listLibraries` 返回已经映射到公共库字段的分页结果，`searchLibraries` 返回有序证据和逐库诊断。

```ts
import { defineKnowledgeProvider } from "@mewvis/knowledge-sdk";

const implementation = defineKnowledgeProvider({
  serviceId: "libraries",
  handlers: {
    "service.probe": (_, { signal }) => probeUpstream(signal),
    async "bases.list"(input, { capabilities, signal }) {
      const page = await listLibraries(input, signal);
      return {
        items: page.items.map(item => ({ ...item, capabilities })),
        nextCursor: page.nextCursor,
      };
    },
    search: (input, { signal }) => searchLibraries(input, signal),
  },
});
```

`service.describe` 及方法清单自动生成。服务统一校验参数、授权、返回范围和 RPC 响应。未实现的方法、未声明的过滤操作或显式检索模式会被拒绝。声明 `capabilities.idempotency` 后，写操作回调需要按上下文的 `idempotencyKey` 实现重放与冲突判断。处理附件传输时，提供附件方法并选择宿主字节网关或签名直传。

第三方字段、凭据、错误信息由接入方转换并脱敏。服务适配层会移除结构化结果中协议未定义的字段，保留明确传入的元数据和错误详情。回调抛出的普通异常转换为通用错误，面向用户的安全提示可使用 `KnowledgeError`。

转发前检查调用者的授权库和方法，转发后校验返回范围并裁剪目录及能力。不同主体使用独立的上游幂等键。若上游使用 `host` 授权，转发服务会为当前连接映射短期凭证。若上游使用 `http` 授权，转发服务会校验允许的来源，客户端直接向文件服务上传或下载。配置见[字节传输与发布](knowledge-attachments.md#字节传输与发布)。上游账号由配置决定，建议为不同信任范围提供独立账号。

内置服务支持通过 `serviceOptions.fileParser` 注入 `extensions`、`maxBatchBytes` 和异步函数 `parse(fileName, bytes, signal)`。函数可调用外部解析器并返回标准文本和出处。原件先校验摘要，任务持久化文件引用，在后台解析。若重新解析或替换失败，已发布版本保持可用。恢复任务时要装配相应解析器。

## 验证服务契约

运行 `pnpm test:knowledge`。其中 `packages/knowledge/app/test/contract.mjs` 通过公开 HTTP 端点和客户端调用服务，按声明的能力验证目录、文件、任务、检索、文档读写及不支持操作的错误。测试记录成功调用的方法，并与声明逐项核对。内置全功能实例需覆盖全部 29 个方法。

`contract.test.mjs` 提供内置、转发、只读示例、HTTP 检索、进程内导入、已注册直传和转发直传七组样例。新增实现时使用独立的临时测试数据，测试会导入资料并执行已授权的删除操作。`no-builtin.test.mjs` 在禁止加载 SQLite、内置解析器、Embedding 和检索模块的进程中验证外部实现。

## 创建和使用

运行环境为 Node.js 22.13 或更高版本，使用内置 `node:sqlite` 的 FTS5 与 JSON 功能。采用 SQLite 时接入方必须提供目录。

```ts
import { setTimeout as delay } from "node:timers/promises";
import { createKnowledgeService } from "@mewvis/knowledge-service";

const knowledge = await createKnowledgeService({
  provider: "builtin",
  storage: { kind: "sqlite", directory: "/caller/owned/knowledge" },
});

try {
  const base = await knowledge.bases.create({ name: "项目资料" });
  const receipt = await knowledge.documents.import(
    {
      knowledgeBaseId: base.id,
      duplicatePolicy: "replace",
      documents: [
        {
          externalId: "manual/chapter-1",
          title: "第一章",
          text: "月亮下的图书馆保存着古老的秘密。",
          source: { uri: "urn:manual:chapter-1" },
          metadata: { topic: "manual" },
        },
      ],
    },
    { idempotencyKey: "chapter-1-v1" },
  );

  // 显式等待任务；SDK 不自动轮询。生产接入应提供适当的等待上限或取消操作。
  let job;
  do {
    await delay(10);
    job = await knowledge.jobs.get({
      knowledgeBaseId: base.id,
      jobId: receipt.id,
    });
  } while (["queued", "running", "cancelling"].includes(job.state));
  if (job.state !== "succeeded")
    throw new Error(job.error?.message ?? job.state);

  const result = await knowledge.search({
    knowledgeBaseIds: [base.id],
    query: "图书馆保存了什么秘密？",
    filter: { operator: "eq", field: "topic", value: "manual" },
  });
  // 使用 result.hits 构造回答上下文与引用；服务不生成聊天回答。
} finally {
  await knowledge.close();
}
```

返回对象实现整个 `KnowledgeClient`，额外提供 `transport / createTransport / close`。接入方通过 `close()` 停止任务、终止正在等待的查询和 Embedding、释放数据库资源。未完成且未被用户取消的任务重新排队，供同目录的新实例恢复。

## 存储与实例

SQLite 后端在指定目录创建 `knowledge.sqlite`，运行时可能出现 `-wal / -shm` 伴随文件。元数据、标准文本、片段、FTS 索引、向量、任务和幂等回执都在这个数据库内，因此文档、索引和任务成功状态可以一起提交。

同一目录同时由一个服务实例负责读写与任务执行，多个调用方复用它提供的 Transport。数据库保存服务身份、游标签名密钥和带进程信息的租约；租约每 5 秒续期，有效期 30 秒。重复启动返回 `CONFLICT`；同机进程已退出时可以立即接管。发布事务会校验持有者，防止丢失租约的实例继续写入。

目录和不同数据库构成不同数据空间；不会因为模块被多处导入而产生全局共享对象。服务身份、回执和分页游标在同目录重启后保留。更新版本或非本模块的数据库会被拒绝，不做清空重建或旧数据兼容。

导入输入在任务非终态时持久化，以支持恢复；任务进入终态后清除任务中的原始输入，保留文档内容、任务结论和逐文档结果。知识库删除后任务历史仍可按原知识库 ID 查询。当前没有自动清理历史任务与幂等回执，需要后续按实际保留策略扩展。

## 文本与索引发布

输入沿用 SDK 的标准文本契约，不直接读取 `source.uri`，也不从业务请求接受本机路径。服务保留原始标准文本，以保证 Unicode 码点偏移、页码/章节映射和引用可复核。清洗后的搜索表示与正文分开保存。

默认分块最长 1200 个 Unicode 码点、重叠 160 个码点，优先在句子、换行和空白边界分割。可通过 `chunking.maxCharacters / overlapCharacters` 调整。每个片段保留标准文本中的半开字符范围和行号；提供 `locations` 时附带对应页码、章节等原始位置。提供页码范围时，分块在页面边界停止，不跨页重叠；PDF 逐页提取由 `providers/builtin/parsing` 的独立工作线程完成。

索引文本采用 NFKC、小写及 CJK 单字/双字组合，查询使用相同规则并排除部分常见中文功能字。原文、元数据值和出处不随检索规范化改变。这提供中文自然问句与短名称的基本词法召回；当前不包含专业分词词典、同义词扩展、查询改写或 reranker。

入库在数据库事务之外完成分块、Embedding 与校验，随后一次事务写入成功文档、片段、向量并更新任务终态。替换失败的文档保持原有版本。批次导入允许部分成功，失败逐文档报告；整库或选中文档重建任一目标失败时不发布本次重建，继续提供上次可用索引。

`externalId` 在一个知识库内唯一。`reject / skip / replace` 行为与 SDK 一致；相同内容、分块配置和向量空间的替换会跳过计算，保留文档 ID 和已发布索引。显式重建会重新执行索引。服务不自动重试付费 Embedding 调用；需要重试时由调用方在查看失败原因后显式发起操作。

任务完成与取消竞态返回实际状态。取消正在运行的任务会丢弃尚未发布的准备结果；提交事务开始后，在完成前不会让其他请求插入写操作。突然退出时，SQLite 事务保证索引与成功状态不会只提交一半；重启会重新排队运行中的未发布任务，将正在取消的任务置为已取消。

## Embedding

当前支持 `openai-compatible` 和 `ollama`，也可通过服务选项注入 `KnowledgeEmbeddingProvider`。配置和注入不能同时使用。

```ts
const knowledge = await createKnowledgeService(
  {
    provider: "builtin",
    storage: { kind: "sqlite", directory: "/caller/owned/knowledge" },
    embedding: {
      provider: "openai-compatible",
      endpoint: "https://embedding.example/v1",
      model: "embedding-model",
      credentialRef: "embedding-secret",
      options: { batchSize: 32, queryTimeoutMs: 5000 },
    },
  },
  {
    resolveCredential: async (reference) => credentials.get(reference),
  },
);
```

OpenAI-compatible 适配器调用 `/embeddings`，Ollama 调用 `/api/embed`；也接受已经包含完整操作路径的 endpoint。指定维度时传入 `dimensions`，Ollama 额外传入 `truncate: false`。OpenAI-compatible 响应按 `index` 还原顺序，并检查索引完整性和唯一性。两个适配器均检查数量、维度、有限数值与非零向量，再归一化存储。

支持的 `embedding.options`：

| 参数                           | 默认值及作用                                                                  |
| ------------------------------ | ----------------------------------------------------------------------------- |
| `batchSize`                    | 云端 32、Ollama 1，最大 256；入库管线还会将工作分成最多 32 个片段的可取消批次 |
| `requestTimeoutMs`             | 文档批次 60000 毫秒                                                           |
| `queryTimeoutMs`               | 查询 10000 毫秒，独立于文档批次                                               |
| `documentPrefix / queryPrefix` | 默认空字符串，由接入方按模型要求配置                                          |
| `includeTitle`                 | 默认 false；开启时文档向量输入包含标题                                        |
| `sendInputType`                | 默认 false；开启时发送 `input_type: document / query`，需供应商支持           |

适配器不猜测模型专用前缀。凭据由接入方解析，不写入知识库数据库或业务响应；不跟随重定向，不继承浏览器凭据。响应上限为 16 MiB，供应商错误只返回归一化错误与 HTTP 状态，不回传原始正文。

向量空间身份包括提供方、模型、地址、维度和输入格式，排除凭据。旋转凭据不会令索引过期；更换向量空间后，已有知识库显示 `degraded`，显式向量检索返回 `NOT_READY`，`auto` 使用词法检索并给出警告。重新导入和局部重建被阻止，必须完成一次整库重建再原子切换空间。注入提供方必须保证自己的 `signature` 随实际模型/格式变化而变化。

## 检索、过滤与限制

关键词召回使用 FTS5 BM25，按 SQLite 的较小值优先排序；不将负分做反向换算。向量召回对选定知识库及元数据范围内的向量计算精确余弦相似度，混合检索通过 RRF 融合排名。知识库范围与元数据条件都在取候选前应用，不先从全库截断再过滤。

当前 SQLite 后端没有 ANN 索引，精确向量扫描适合有限规模本地资料。默认单库每次向量查询最多扫描 20000 个片段、估算数据量 128 MiB。超过限制时，显式 `vector / hybrid` 返回错误；`auto` 回退词法召回并在 `warnings` 中解释。没有通用相似度阈值，调用方应根据结果和出处判断是否适合用于回答。

其他默认限制为：每次导入 100 份文档，每份 2000000 个码点，每库 100000 个片段；请求 JSON 16 MiB，单任务向量准备区 128 MiB；每次检索 100 个结果、64 个知识库、8192 码点查询；列表每页最多 100 项。部分容量可通过 `options.limits` 调整，服务在能力描述中公布可表达的限制。

过滤覆盖 SDK 的全部操作符。`field` 是顶层文档元数据键，包含点号的键也按字面名称处理。标量比较保留 JSON 类型：数字 1、布尔 true 和字符串 "1" 不相等；null 与不存在的字段不同。`ne / notIn` 要求字段存在；逻辑 `not` 按子条件的真假取反。字段和值均绑定参数，不解释为 SQL 或 JSON 路径。过滤最多 128 个节点、16 层及 512 个参数。

分页使用数据库密钥签名的不透明游标，绑定方法、资源与可信访问视图。片段分页还绑定文档和索引修订；重建后应从第一页重新读取。列表不承诺跨写入的历史快照，调用方应在资料变化后刷新列表。

## 宿主授权接入

```ts
import { createKnowledgeClient } from "@mewvis/knowledge-sdk";

// 这段由可信宿主执行，身份和授权不来自子应用请求体。
const applicationTransport = knowledge.createTransport({
  subjectId: "application:reader",
  knowledgeBaseIds: [allowedBaseId],
  methods: ["service.describe", "bases.list", "bases.get", "search"],
});
const client = createKnowledgeClient(applicationTransport);
```

未指定知识库范围的 Transport 属于可信全库视图；`knowledgeBaseIds: []` 不授予任何知识库。受限视图不能创建新知识库，宿主应先创建并明确授权相应 ID。业务端不能更改 Transport 的身份、授权或存储后端。静态访问视图没有独立的用户/角色数据库，动态权限更新由宿主替换相应 Transport。

服务在执行和召回前校验方法及知识库范围；知识库列表也受同一范围限制。文档、片段与任务查找同时约束所属知识库。幂等键按可信 `subjectId` 隔离，同一键同内容重放原始回执，不同内容返回 `CONFLICT`；重放的任务回执可能仍显示接受时状态，应使用 `jobs.get` 查询最新进度。

该示例展示可信侧如何限制 Transport。当前宿主工作台与聊天继续使用[目录知识库](rag.md)。

## 开源设计参考

本实现独立编写 TypeScript 代码，借鉴以下内部边界，不引入上游应用运行时：

| 上游源码                                                                                                                                                                                                                                                   | 采用的设计                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| [Dify DocumentIndexingService](https://github.com/langgenius/dify/blob/main/api/services/knowledge/indexing/execution.py)                                                                                                                                  | 入库按阶段编排，网络计算与持久化边界分开，保留错误及文档状态                |
| [RAGFlow PipelineExecutor](https://github.com/infiniflow/ragflow/blob/main/internal/ingestion/task/pipeline_executor.go)及[ChunkIndexWriter](https://github.com/infiniflow/ragflow/blob/main/internal/ingestion/task/chunk_index_writer.go)                | 分批索引与可取消任务，完成前使结果可检索，将索引结果与状态最终确认分开      |
| [Haystack InMemoryDocumentStore](https://github.com/deepset-ai/haystack/blob/main/haystack/document_stores/in_memory/document_store.py)及[DocumentStore 协议](https://github.com/deepset-ai/haystack/blob/main/haystack/document_stores/types/protocol.py) | 实例数据空间、显式生命周期、重复策略、统一索引/查询文本规范化及后端检索能力 |

本地实现使用单 SQLite 事务发布，以获得明确的成功时点；未来非事务型远端后端需要用自身的版本/索引发布机制实现相同公共语义。

## 验证

仓库根目录运行：

```sh
pnpm test:knowledge-sdk
pnpm test:knowledge-service
```

服务测试使用临时真实 SQLite、真实本机 HTTP Embedding 夹具和会突然退出的子进程，覆盖 SDK 操作、中文召回、BM25/RRF、提前过滤、错误降级、重复策略、出处、权限视图、幂等与游标、原子替换/重建、取消、重启与崩溃恢复。HTTP 夹具验证请求协议与超时，不代表已使用生产模型评估真实语义检索质量。
