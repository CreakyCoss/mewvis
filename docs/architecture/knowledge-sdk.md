# 知识库 SDK

`@mewvis/knowledge-sdk` 提供连接、服务商发现、统一业务接口和协议校验。调用方只需传入 `{ provider, config }`。配置记录的名称、ID、默认选项、密钥托管和持久化方式由调用方决定。独立 SDK 不读写宿主数据库或浏览器存储。

## 直接调用

```ts
import { Knowledge } from "@mewvis/knowledge-sdk";

const options = {
  provider: "mewvis",
  config: { endpoint: "https://kb.example.com/api/knowledge", token },
};
const kb = await Knowledge.connect(options);
try {
  const { items } = await kb.bases.list();
  const base = items[0];
  if (!base) throw new Error("没有可用的知识库");
  const result = await kb.search({ knowledgeBaseIds: [base.id], query: "差旅制度" });
  console.log(result.hits);
} finally {
  await kb.close();
}
```

文件也可以直接通过连接操作。下面的 `file` 是标准 `File`，`kb` 是已连接的 `KnowledgeConnection`。请先检查目标库是否开放所需方法，等待入库任务成功后再检索新文件。

```ts
const job = await kb.documents.upload({ knowledgeBaseId, files: [file] });
const progress = await kb.jobs.get({ knowledgeBaseId, jobId: job.id });
```

需要在提交前预览时，先调用 `kb.attachments.upload({ knowledgeBaseId, file })` 获取附件，使用附件 ID 请求 `documents.preview`，再调用 `documents.importFiles`。可通过 `kb.attachments.download({ knowledgeBaseId, attachmentId })` 取得已校验的原件字节、文件名及媒体类型。

## 服务商与连接

| SDK 方法 | 用途 |
| --- | --- |
| `listProviders()` | 读取当前环境注册的服务商描述，未包含连接实例和凭据 |
| `getProvider(id)` | 获取单个服务商和 `configSchema` |
| `validateConfig(options)` | 校验配置，应用默认值，返回冻结的参数副本 |
| `testConnection(options)` | 打开临时连接，读取能力与探测结果，随后释放 |
| `connect(options, { timeoutMs })` | 创建独立连接，返回业务方法和 `close()` |

环境决定可用服务商。默认的 `Knowledge` 可以直接访问标准 HTTP 协议。Node 启动代码通过 [Service](knowledge-service.md) 的 `createServiceSDK()` 一次装配内置服务、WeKnora 等实现，业务代码只持有返回的 `KnowledgeSDK`。自定义环境可通过 `createKnowledgeSDK(drivers)` 传入自己的实现。各实例的注册表彼此隔离。宿主通过 `createServiceSDK({ registry })` 选择[已注册服务商](knowledge-service.md#注册与配置适配器)，服务端启动配置与 SDK 连接都采用 `{ provider, config }`。凭据引用和直传来源只接受服务端配置。

每个 `KnowledgeDriver` 声明 `id`、`name`、`configSchema` 和 `connect(config)`。配置使用 JSON Schema 的子集，支持对象、数组、字符串、枚举、HTTP(S) 地址、数字、整数、布尔值、必填项、默认值和取值范围。对象拒绝未知字段。凭据用 `writeOnly: true` 标记。[整页应用](knowledge-app.md) 用同一份描述生成表单。权限、连通性及跨字段限制由具体实现检查。

## 包入口

`packages/knowledge/sdk/index.ts` 声明 `KnowledgeSDK`、`KnowledgeConnection` 与 `KnowledgeClient`。业务数据和消息定义在 `contracts.ts`，驱动与能力实现接口在 `provider.ts`，执行、校验和传输代码位于 `internal/`。SDK 无运行时包依赖。

服务实现可以用 `defineKnowledgeProvider` 声明支持的操作。已有 RPC 通道可以传给 `createKnowledgeClient(transport)`，需要文件传输和关闭能力时用 `createKnowledgeConnection(provider)`。服务部署配置由 `@mewvis/knowledge-service/configuration` 处理。业务消息不传存储目录、原始向量或凭据。

## 对外操作

当前 v2 定义以下 29 个操作。每个服务按实际能力声明支持的子集。所有资源 ID 都是服务数据空间内的不透明标识。

| 分组   | 方法                                                      | 返回及语义                                                  |
| ------ | --------------------------------------------------------- | ----------------------------------------------------------- |
| 服务   | `service.describe`                                        | 仅返回服务 ID、协议版本和当前可用能力 |
| 服务   | `service.probe`                                           | 存储、检索等检查项及 `ready / degraded / unavailable` 状态  |
| 知识库 | `bases.list / get`                                        | 可访问的知识库及其能力                                      |
| 知识库 | `bases.create / update`                                   | 创建知识库或更新名称、描述、元数据                          |
| 知识库 | `bases.delete / reindex`                                  | 返回删除或全库重建任务                                      |
| 文档   | `documents.list / get`                                    | 文档摘要列表，或包含标准文本的文档详情                      |
| 文档   | `documents.preview` | 根据同库附件引用读取可选的正文预览 |
| 文档   | `documents.importFiles` | 提交附件 ID 列表，返回导入任务 |
| 文档   | `documents.reparse` | 按文档 ID 重新解析，返回导入任务 |
| 文档   | `documents.import`                                        | 接受标准文本批次，返回导入任务                              |
| 文档   | `documents.delete / reindex`                              | 处理显式指定的非空文档 ID 列表，返回任务                    |
| 附件   | `attachments.list / get`                                  | 原始附件元数据，不返回存储路径或字节                        |
| 附件   | `attachments.createUpload / completeUpload / abortUpload` | 申请短期授权、确认完整性或放弃上传                          |
| 附件   | `attachments.createDownload / delete`                     | 申请短期下载授权，或删除无引用附件                          |
| 片段   | `chunks.list / get`                                       | 指定文档的分块预览及出处                                    |
| 检索   | `search`                                                  | 最终排好序的证据片段和逐库诊断                              |
| 任务   | `jobs.list / get / cancel`                                | 查看或请求取消指定知识库的任务                              |

没有隐式“删除全部”参数。全库重建使用明确的 `bases.reindex`。列表使用不透明 `cursor` 和可选 `limit`；页结果始终包含 `nextCursor`，最后一页为 `null`。游标绑定同一操作、知识库和筛选条件，服务不能将它解释为调用方提供的 SQL。

`bases.update` 的 `patch` 必须非空；省略字段保持原值，传入 `metadata` 替换整个元数据对象。知识库的独立性不依赖资料原先所在的文件夹，`source.uri` 仅保留来源。

## 能力发现与只读后端

服务和每个知识库都返回 `KnowledgeCapabilities`：支持的方法、检索模式、元数据过滤操作符、幂等支持和可选限制。服务可以提供比某个只读知识库更多的管理能力；调用方需要同时遵守服务和目标库的能力。

一个外部只读库可以仅声明检索相关方法，其他操作返回 `NOT_SUPPORTED`。未实现的过滤条件或显式检索模式也必须返回 `NOT_SUPPORTED`，不能静默忽略过滤而扩大查询范围。文件上传会查询能力和限制。业务授权由服务逐次检查。

RPC 只接受版本 2。请求参数和 `service.describe` 的顶层字段严格校验。描述仅包含 `protocolVersion`、`serviceId`、`capabilities`，服务 ID 是稳定的不透明标识。调用方按能力选择方法，不根据 ID 判断实现。探测项使用目录、检索、附件等功能名称。

服务适配器在转交第三方响应时调用 `parseKnowledgeResponse(method, response, { stripUnknown: true })`，只保留已定义的结构字段。此选项作用于响应副本，保留自由格式的 `metadata` 和错误 `details`。接入方仍须显式构造公共结果并对凭据、来源和错误内容脱敏。

## 文件入库与预览

支持文件入库的服务可以通过 `fileExtensions` 声明支持的扩展名，并用 `limits.maxAttachmentBytes`、`limits.maxBatchBytes` 和 `limits.maxImportDocuments` 控制单文件、批次大小及数量。界面取服务与目标库共同支持的能力及更小的限额。没有文档总数时不显示零，只有检索片段时不假设可以定位到正文。

文件传输完成后，提交 `documents.importFiles({ knowledgeBaseId, attachmentIds, duplicatePolicy })`。附件 ID 在批次内不可重复。替换指定文档时需提供 `replaceDocumentId`、单个附件和 `duplicatePolicy: "replace"`。重新解析使用 `documents.reparse({ knowledgeBaseId, documentId })`。文件替换不依赖 `externalId`。当服务和目标库允许重解析且 `documents.get` 返回 `canReparse: true` 时，工作台按文档 ID 发起重解析。服务可以自行保管原件，无需提供下载权限或向客户端公开附件 ID。两种操作都以 `kind: "import"` 进入任务系统。

预览独立于提交，可用 `warnings` 返回用户可读的处理提示。内置服务的 `documents.preview` 最多返回前 20,000 个 Unicode 码点，并标明是否截断。服务执行导入时读取原件，浏览器不会回传预览正文。详见[原始附件存储](knowledge-attachments.md)。

## 标准文本导入与任务

`documents.import` 的输入文档为 `KnowledgeTextDocument`：标题、纯文本、可选来源、元数据、稳定 `externalId`，以及文本范围到页码或章节的映射。输入不接受宿主路径、文件对象、Base64 或原始向量。来源可用 `source.attachmentId` 关联同库已完成上传的原件，SQLite 服务在配置附件存储后校验此关联。已获得标准文本的接入方可以直接调用此接口。

```ts
const accepted = await knowledge.documents.import(
  {
    knowledgeBaseId: "base-a",
    duplicatePolicy: "replace",
    documents: [
      {
        externalId: "manual/chapter-1",
        title: "第一章",
        text: "蓝鹭计划的档案存放于北塔。",
        source: { uri: "urn:manual:chapter-1", mediaType: "text/plain" },
        metadata: { topic: "novel" },
      },
    ],
  },
  { idempotencyKey: "chapter-1-revision-2" },
);

const job = await knowledge.jobs.get({
  knowledgeBaseId: "base-a",
  jobId: accepted.id,
});
```

导入默认使用 `reject` 重复策略。`skip / replace` 要求每份输入都有库内稳定的 `externalId`；同一批次不允许重复 `externalId`。服务生成自己的文档 ID，并负责维护外部 ID 的映射，不能拿文件名隐式覆盖文档。

导入、删除和重建返回任务，表示服务已接受操作，不代表已完成。任务状态为 `queued / running / cancelling / succeeded / partially_succeeded / failed / cancelled`。进度的 `processed` 包含成功、失败和跳过项，未知总数用 `null` 表示。失败应返回可定位的错误，批次结果可包含逐文档结论。

任务 `succeeded` 表示操作完成：导入和重建的成功文档已可供后续检索，删除的目标已不再出现在后续结果中。部分成功必须使用 `partially_succeeded`，不能用整体成功掩盖失败项。后续服务实现需要确保重建失败保留上一次可用索引，并明确发布时点；SDK 本身不实现索引发布。

客户端不自动轮询或重试。`jobs.cancel` 请求服务端取消任务，响应仍可能是 `cancelling`；任务完成与取消竞态应返回实际状态。终态任务的取消请求返回当前终态，服务不应重新执行任务。

## 检索与出处

```ts
const result = await knowledge.search(
  {
    knowledgeBaseIds: ["base-a"],
    query: "蓝鹭计划的档案在哪里？",
    mode: "auto",
    limit: 8,
    filter: { operator: "eq", field: "topic", value: "novel" },
  },
  { signal: abortController.signal, timeoutMs: 5000 },
);
```

查询必须显式传入非空、去重的 `knowledgeBaseIds`，缺省或空数组不表示全部知识库。服务应在检索候选生成前应用授权和知识库范围。客户端也校验结果范围，拒绝其他库、其他文档、错误任务或错误片段的响应；这一校验不能代替服务端隔离。

元数据过滤为结构化 AST：`eq / ne / gt / gte / lt / lte / in / notIn / exists`，以及 `and / or / not`。`field` 指文档元数据字段，由适配器安全映射；不接受数据库查询语言。

检索模式为 `auto / keyword / vector / hybrid`。`auto` 允许服务选择可用方案，发生降级时通过诊断警告说明；显式模式必须受支持。结果数组顺序就是最终相关性顺序。可选分数包含数值、类型和排序方向，既不保证位于 0–1，也不保证跨库可比较，因此公共接口不提供通用 `minScore` 阈值。

片段保留标题、文本、知识库 ID，以及可用的文档 ID、文档修订、片段 ID、来源 URI、页码、章节、行号和文本位置。`hit.id` 是结果内唯一的证据标识，不等同于可读取的 `chunkId`。远端缺少文档读取能力时，仍可直接使用结果中的证据；回答引用应绑定这次结果的快照。SDK 不生成回答、编号、XML 提示词或聊天记录，也不读取/下载 `source.uri`。

字符位置统一使用从 0 开始、右端不包含的 Unicode 码点偏移，行号和页码从 1 开始；`locations` 的范围针对标准文本，不是原始 PDF 字节位置。这样不同语言的服务适配器可以保持一致。

检索始终包含每个请求库的诊断：成功的空结果也是 `ok`。默认任一库失败即返回错误；只有显式 `allowPartial: true` 才能返回 `partial`，并逐库携带失败原因。失败库不能贡献结果片段。嵌入模型异常等降级信息进入 `warnings`，不能静默伪装为“没有资料”。

## Transport 与错误

```ts
import { createKnowledgeClient } from "@mewvis/knowledge-sdk";

const knowledge = createKnowledgeClient({
  version: 2,
  async request(request, options) {
    // 由宿主实现应用桥接；身份和授权绑定在此连接上。
    return hostTransport.request(request, options);
  },
});
```

消息均为可序列化 JSON，调用选项中的 `AbortSignal` 不进入消息。请求包含 `{ version: 2, method, params, idempotencyKey? }`；成功响应为 `{ version: 2, ok: true, value, requestId? }`，失败为 `{ version: 2, ok: false, error, requestId? }`。`parseKnowledgeRequest` 供服务端共用结构校验，`parseKnowledgeResponse` 和 `validateKnowledgeResult` 检查返回结构及请求范围。

SDK 在发送前复制并冻结请求，在交付前复制并冻结结果；拒绝循环、类实例、访问器、稀疏数组、`undefined`、`bigint`、符号和非有限数值。JSON 最多嵌套 64 层、遍历 100,000 个节点，文本长度和业务批次限制另由服务能力描述。可选字段应省略，不能显式传入 `undefined`。

`KnowledgeError` 保留稳定错误码、可选 `requestId`、`retryAfterMs` 和结构化详情。错误分为参数/认证/权限、未找到/冲突、不支持/未就绪、限流/不可用、超时/取消、服务内部错误、无效响应和传输错误。未知错误码和损坏响应归为 `INVALID_RESPONSE`。无结果返回空列表，不能与错误混淆。

`signal / timeoutMs` 控制当前调用的等待和传输；取消或超时不能证明服务未执行写入，也不撤销已经接受的任务。取消服务端工作使用 `jobs.cancel`。SDK 不设默认超时，可由客户端构造参数或每次调用指定。

幂等键只允许用于写操作。服务声明支持时，同一键和相同方法/参数应返回原操作；同一键对应不同内容应返回 `CONFLICT`。不支持时返回 `NOT_SUPPORTED`。SDK 不实现幂等记录，也不会自动重发付费或写请求。

### HTTP Transport

```ts
import { createKnowledgeClient } from "@mewvis/knowledge-sdk";
import { createKnowledgeHttpTransport } from "@mewvis/knowledge-sdk/http";

const knowledge = createKnowledgeClient(
  createKnowledgeHttpTransport({
    endpoint: "https://knowledge.example/rpc",
    headers: async () => ({
      authorization: `Bearer ${await resolveServiceToken()}`,
    }),
  }),
  { timeoutMs: 5000 },
);
```

HTTP Transport 向指定的完整端点发送 POST，不自动追加路径。它只理解本 SDK 的协议，不是 Dify、RAGFlow 或 MongoDB 客户端。应用沙箱可由接入方提供授权通道，HTTP 凭据解析留在可信侧。

Transport 使用 `credentials: omit`、禁用重定向和缓存，不自动重试。默认响应上限 16 MiB，可用 `maxResponseBytes` 调整；响应按 UTF-8 校验。非成功 HTTP 响应中的合法协议错误仍交给客户端处理；代理等返回的非协议错误按 HTTP 状态归一化，保留可用的 `Retry-After`，不把原始错误正文暴露为错误消息。

## 开源参考与取舍

接口设计参考以下上游公开文档和源码，核对日期为 2026-10-26。它们提供设计依据，本包没有引入其运行时依赖或复制实现。

| 项目                                                                                                                                                                                                                                                                   | 参考内容                                                           | 本 SDK 的取舍                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| [Dify 外部知识库](https://github.com/langgenius/dify-docs/blob/main/en/self-host/use-dify/knowledge/connect-external-knowledge-base.mdx)及[外部检索协议](https://github.com/langgenius/dify-docs/blob/main/en/self-host/use-dify/knowledge/external-knowledge-api.mdx) | 连接与具体知识库分离，外部来源可以只提供检索，结果包含内容与元数据 | 宿主配置与业务接口分离；按能力支持只读库；使用自有版本化协议，并保留更明确的证据和诊断 |
| [RAGFlow Dataset SDK](https://github.com/infiniflow/ragflow/blob/main/sdk/python/ragflow_sdk/modules/dataset.py)及[Chunk 模型](https://github.com/infiniflow/ragflow/blob/main/sdk/python/ragflow_sdk/modules/chunk.py)                                                | 文档管理、异步解析/取消、文档与片段来源及检索分数组成              | 文档导入与任务查询分开；明确取消语义；片段保留来源，客户端不自动轮询                   |
| [Haystack DocumentStore 协议](https://github.com/deepset-ai/haystack/blob/main/haystack/document_stores/types/protocol.py)                                                                                                                                             | 可替换存储协议、元数据过滤、重复写入策略，检索与后端能力关联       | 统一服务契约、显式过滤与重复策略；供应商和数据库实现留在服务包内部                     |

公共知识库接口不包含聊天生成，也不直接暴露向量数据库操作。这样宿主、独立应用和远端代理可以使用同一个消费端协议，而内部实现仍能独立演进。

## 验证

在仓库根目录运行：

```sh
pnpm test:knowledge-sdk
```

测试包含严格 TypeScript 调用示例、全部方法的消息往返、文本导入与显式任务查询、Unicode 出处、结果范围、部分失败、无结果、错误分类、超时取消，以及本机临时 HTTP 服务的协议联调。这些测试验证 SDK 契约与传输，不代表实际数据库、远端供应商或检索质量已经实现或验收。
