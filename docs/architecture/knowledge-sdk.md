# 知识库 SDK

`@mewvis/knowledge-sdk` 提供服务连接、供应商发现、配置管理、目录、上传、检索和任务接口。管理页面、宿主和脚本使用同一个 SDK。数据持久化由[独立服务](knowledge-service.md)负责。

## 连接独立服务

```ts
import { Knowledge } from "@mewvis/knowledge-sdk";

const knowledge = await Knowledge.connect({ endpoint: "http://127.0.0.1:4317" });
try {
  const { providers, connections, unavailable } = await knowledge.catalog.list();
  const names = new Map(providers.map(p => [p.id, p.name]));
  for (const connection of connections) {
    const { id, name, provider, service, bases } = connection;
    console.log(id, name, names.get(provider) ?? provider, service.serviceId);
    for (const base of bases) console.log(base.id, base.name, base.state);
  }
  for (const failed of unavailable) console.warn(failed.id, failed.code);
} finally {
  await knowledge.close();
}
```

`endpoint` 可以指向服务根地址或完整 RPC 地址。启用认证时传入 `token`。`Knowledge.connect` 只接收知识库服务的地址、可选访问令牌和请求选项。服务端返回的 `canManage` 表示能否修改连接配置。供应商地址和 API Key 在连接建立后通过配置接口提交。

可在 `Knowledge.connect` 中传入 `onUnauthenticated` 回调。初次连接认证失败时，调用直接抛出错误。连接成功后若请求返回 401，SDK 会向服务确认凭据是否失效。只有服务本身拒绝凭据才通知调用方重新认证，供应商密钥失效由供应商配置页面处理。

跨域使用 SDK 时，服务端需将页面来源加入 `clientOrigins`。`knowledge.web` 描述当前调用方可以使用的页面入口。`none` 表示纯 API 服务，`standalone` 表示可在浏览器打开，`embeddable` 表示还可在当前来源内嵌。详见[宿主连接方式](knowledge-app.md#在宿主中连接)。

| 接口 | 行为 |
| --- | --- |
| `system.canSelectDirectory`、`system.selectDirectory({ signal }?)` | 查询服务是否支持本机目录弹窗。用户确认后返回绝对路径，取消返回 `null` |
| `providers.list()`、`providers.get(id)` | 返回服务端允许添加的服务商及其配置字段和默认值 |
| `connections.list({ signal }?)`、`connections.get(id, { signal }?)` | 获取连接 ID、名称、服务商、可见配置和已设置的密钥字段名 |
| `connections.test({ provider, config }, id?)` | 检查连接，编辑已有配置时可传入原连接 ID。返回 `status`，支持只读统计的本地供应商还返回 `baseCount`，省略时表示数量未知 |
| `connections.create({ name, provider, config })` | 创建配置并返回服务端分配 ID 的记录 |
| `connections.update(id, input)`、`connections.remove(id)` | 更新同一供应商的连接，或移除连接记录 |
| `catalog.list({ connectionId, signal, timeoutMs }?)` | 汇总供应商描述、已配置连接、服务描述、知识库及连接错误 |
| `bases.list({ connectionId })` | 返回指定连接的全部知识库。省略参数时汇总各连接，单独列出不可用的连接 |
| `open(id, { signal }?)` | 打开完整业务客户端，可管理知识库、文档、任务和原件 |
| `documents.upload({ connectionId, knowledgeBaseId, files })` | 向选定知识库上传文件，返回任务 |
| `search({ targets, query })` | 按连接分组检索，结果保留连接 ID |

同一服务商可保存多个连接，不同连接可能返回相同知识库 ID。宿主应保存 `connectionId` 和 `knowledgeBaseId` 这一对标识，并按返回的能力决定哪些操作可用。

供应商可将字符串字段标记为 `format: "directory"`。页面在服务支持时显示目录选择按钮，仅在用户点击后调用 `knowledge.system.selectDirectory()`。返回值用于填充字段，保存仍需调用连接管理接口。手动填写时使用服务所在电脑的路径。

## 聚合目录

`knowledge.catalog.list()` 在当前授权范围内读取所有已配置的连接。SDK 最多并行读取 4 个连接，逐连接展开所有分页，返回顺序遵循连接列表和各服务的目录顺序。各连接的游标和错误互相独立，退出时 SDK 关闭临时客户端。

| 字段 | 内容 |
| --- | --- |
| `providers` | 当前服务公开的供应商类型描述。受限部署可能为空，可以直接使用连接的 `provider` 标识。 |
| `connections` | 每项包含 `id`、`name`、`provider`、可选的 `readOnly`、完整的 `service` 描述和 `bases` 数组。空连接保留空数组。 |
| `unavailable` | 获取失败的连接标识、名称、供应商和错误码 `code`。只列出完整读取成功的目录，失败连接的部分分页不会混入结果。 |

返回的 `service` 保留服务标识、协议版本和能力。各个 `base` 保留原始状态、元数据、能力和统计信息。聚合目录不携带连接配置和凭据，也不枚举文档。消费端负责按业务能力筛选，决定如何分组、展示和保存选择。只需要平铺知识库时可以调用 `knowledge.bases.list()`，它复用同一聚合逻辑。

指定 `connectionId` 时只读取该连接，失败时直接抛出错误。传入 `signal` 可以取消整次读取，`timeoutMs` 控制每次业务 RPC 的超时。每次调用都会重新读取目录。

## 选择供应商和连接

`providers` 列出可配置的供应商类型，`connections` 列出已经配置的实例。一个供应商可以有多个实例。先连接独立服务，再根据页面上选中的连接 ID 打开业务客户端。即使服务启动时已经指定固定供应商，也从连接列表读取它的 ID。

```ts
const profiles = await knowledge.connections.list();
const selected = profiles.find(profile => profile.id === selectedConnectionId);
if (!selected) throw new Error("请选择有效的连接");
const kb = await knowledge.open(selected.id);
try {
  const { items } = await kb.bases.list();
  const base = items.find(item => item.id === selectedBaseId);
  if (!base) throw new Error("请选择有效的知识库");
  const result = await kb.search({ knowledgeBaseIds: [base.id], query: "差旅制度" });
  console.log(result.hits);
} finally {
  await kb.close();
}
```

如果还没有连接，可在 `canManage` 为真时新增。下面的 `providerId` 来自用户选择，`config` 由表单按 `configSchema` 收集。固定部署中的连接标有 `readOnly`，它的配置由启动参数控制。

```ts
const provider = await knowledge.providers.get(providerId);
const input = { provider: provider.id, config };
const probe = await knowledge.connections.test(input);
if (probe.status === "ready") {
  const saved = await knowledge.connections.create({ name, ...input });
  console.log(saved.id);
}
```

文件也可以直接通过连接操作。下面的 `file` 是标准 `File`，`kb` 是已连接的 `KnowledgeConnection`。请先检查目标库是否开放所需方法，等待入库任务成功后再检索新文件。

```ts
const job = await kb.documents.upload({ knowledgeBaseId, files: [file] });
const progress = await kb.jobs.get({ knowledgeBaseId, jobId: job.id });
```

需要在提交前预览时，先调用 `kb.attachments.upload({ knowledgeBaseId, file })` 获取附件，使用附件 ID 请求 `documents.preview`，再调用 `documents.importFiles`。可通过 `kb.attachments.download({ knowledgeBaseId, attachmentId })` 取得已校验的原件字节、文件名及媒体类型。

## 供应商配置

服务端注册供应商，SDK 在建立连接时读取服务返回的公开描述。配置使用 JSON Schema 的子集，支持对象、数组、字符串、枚举、HTTP(S) 地址、数字、整数、布尔值、必填项、默认值和取值范围。对象拒绝未知字段。凭据用 `writeOnly: true` 标记。[整页应用](knowledge-app.md) 用同一份描述生成表单。权限、连通性及跨字段限制由具体实现检查。

## 包入口

应用从 `@mewvis/knowledge-sdk` 导入 `Knowledge`。调用 `Knowledge.connect` 得到 `KnowledgeWorkspace`，再通过 `open(connectionId)` 获得 `KnowledgeConnection`。下文的 `kb` 均指打开后的业务客户端。调用 `knowledge.close()` 会关闭它创建的所有业务客户端，服务进程仍由启动方管理。

协议消息定义在 `contracts.ts`，服务商能力和配置描述定义在 `provider.ts`。服务适配器可以使用 `defineKnowledgeProvider` 声明实现，用 `@mewvis/knowledge-sdk/protocol` 处理底层协议和上游服务转发。部署专用配置由 `@mewvis/knowledge-service/configuration` 处理。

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
const accepted = await kb.documents.import(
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

const job = await kb.jobs.get({
  knowledgeBaseId: "base-a",
  jobId: accepted.id,
});
```

导入默认使用 `reject` 重复策略。`skip / replace` 要求每份输入都有库内稳定的 `externalId`；同一批次不允许重复 `externalId`。服务生成自己的文档 ID，并负责维护外部 ID 的映射，不能拿文件名隐式覆盖文档。

导入、删除和重建返回任务，表示服务已接受操作，不代表已完成。任务状态为 `queued / running / cancelling / succeeded / partially_succeeded / failed / cancelled`。进度的 `processed` 包含成功、失败和跳过项，未知总数用 `null` 表示。失败应返回可定位的错误，批次结果可包含逐文档结论。

任务 `succeeded` 表示操作完成：导入和重建的成功文档已可供后续检索，删除的目标已不再出现在后续结果中。部分成功必须使用 `partially_succeeded`，不能用整体成功掩盖失败项。后续服务实现需要确保重建失败保留上一次可用索引，并明确发布时点；SDK 本身不实现索引发布。

客户端不自动轮询或重试。`jobs.cancel` 请求服务端取消任务，响应仍可能是 `cancelling`。任务完成与取消同时发生时应返回实际状态。终态任务的取消请求返回当前终态，服务不应重新执行任务。

## 检索与出处

```ts
const result = await kb.search(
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

当服务与库都声明 `capabilities.documentSearch` 时，可以在 `kb.search` 中传入非空、去重的 `documentIds`，此时只能指定一个知识库。服务在关键词排序和向量候选生成前限制文档范围。SDK 会拒绝缺少文档 ID 或超出该范围的命中。省略 `documentIds` 时检索整个所选库。

元数据过滤为结构化 AST：`eq / ne / gt / gte / lt / lte / in / notIn / exists`，以及 `and / or / not`。`field` 指文档元数据字段，由适配器安全映射；不接受数据库查询语言。

检索模式为 `auto / keyword / vector / hybrid`。`auto` 允许服务选择可用方案，发生降级时通过诊断警告说明；显式模式必须受支持。结果数组顺序就是最终相关性顺序。可选分数包含数值、类型和排序方向，既不保证位于 0–1，也不保证跨库可比较，因此公共接口不提供通用 `minScore` 阈值。

片段保留标题、文本、知识库 ID，以及可用的文档 ID、文档修订、片段 ID、来源 URI、页码、章节、行号和文本位置。`hit.id` 是结果内唯一的证据标识，不等同于可读取的 `chunkId`。远端缺少文档读取能力时，仍可直接使用结果中的证据；回答引用应绑定这次结果的快照。SDK 不生成回答、编号、XML 提示词或聊天记录，也不读取/下载 `source.uri`。

字符位置统一使用从 0 开始、右端不包含的 Unicode 码点偏移，行号和页码从 1 开始；`locations` 的范围针对标准文本，不是原始 PDF 字节位置。这样不同语言的服务适配器可以保持一致。

检索始终包含每个请求库的诊断：成功的空结果也是 `ok`。默认任一库失败即返回错误；只有显式 `allowPartial: true` 才能返回 `partial`，并逐库携带失败原因。失败库不能贡献结果片段。嵌入模型异常等降级信息进入 `warnings`，不能静默伪装为“没有资料”。

## HTTP 请求与业务 RPC

RPC 指远程过程调用。本项目使用自定义的 v2 消息格式，通过 HTTP 传输。应用调用方法，SDK 负责把方法名和参数编码成请求，并校验服务端的返回值。

| 操作 | HTTP 行为 |
| --- | --- |
| `Knowledge.connect({ endpoint })` | 向 `/api/knowledge/connections` 发送 `POST`，请求体为 `{"action":"info"}` |
| `knowledge.providers.list()` | 读取初始化时取得的供应商描述 |
| `knowledge.connections.list()` | 向同一管理端点发送 `{"action":"list"}` |
| `knowledge.catalog.list()` | 读取连接列表，按连接 ID 调用 `service.describe` 和分页的 `bases.list` |
| `knowledge.open(id)` | 用 `{"action":"get","id":"…"}` 确认连接，再将 ID 绑定到后续请求头 |
| `kb.search(params)` | 向 `/api/knowledge` 发送带方法名和参数的 v2 请求 |

例如调用 `kb.search({ knowledgeBaseIds: ["guide"], query: "出差报销" })` 时，假设当前连接 ID 为 `conn-1`，关键报文如下。

```http
POST /api/knowledge HTTP/1.1
Content-Type: application/json
X-Knowledge-Connection: conn-1

{"version":2,"method":"search","params":{"knowledgeBaseIds":["guide"],"query":"出差报销"}}
```

服务端按连接 ID 找到供应商实例，校验方法、权限及知识库范围，再执行检索。跨连接的 `knowledge.search({ targets, query })` 会按连接分组调用。原件字节走单独的文件传输通道。

业务 RPC 的消息均为可序列化 JSON，调用选项中的 `AbortSignal` 不进入消息。请求包含 `{ version: 2, method, params, idempotencyKey? }`；成功响应为 `{ version: 2, ok: true, value, requestId? }`，失败为 `{ version: 2, ok: false, error, requestId? }`。`parseKnowledgeRequest` 供服务端共用结构校验，`parseKnowledgeResponse` 和 `validateKnowledgeResult` 检查返回结构及请求范围。

SDK 在发送前复制并冻结请求，在交付前复制并冻结结果；拒绝循环、类实例、访问器、稀疏数组、`undefined`、`bigint`、符号和非有限数值。JSON 最多嵌套 64 层、遍历 100,000 个节点，文本长度和业务批次限制另由服务能力描述。可选字段应省略，不能显式传入 `undefined`。

`KnowledgeError` 保留稳定错误码、可选 `requestId`、`retryAfterMs` 和结构化详情。错误分为参数/认证/权限、未找到/冲突、不支持/未就绪、限流/不可用、超时/取消、服务内部错误、无效响应和传输错误。未知错误码和损坏响应归为 `INVALID_RESPONSE`。无结果返回空列表，不能与错误混淆。

`signal / timeoutMs` 控制当前调用的等待和传输；取消或超时不能证明服务未执行写入，也不撤销已经接受的任务。取消服务端工作使用 `jobs.cancel`。业务客户端默认超时 60 秒，可在单次调用中指定 `timeoutMs`。

幂等键只允许用于写操作。服务声明支持时，同一键和相同方法/参数应返回原操作；同一键对应不同内容应返回 `CONFLICT`。不支持时返回 `NOT_SUPPORTED`。SDK 不实现幂等记录，也不会自动重发付费或写请求。

SDK 发送请求时不携带浏览器 Cookie，禁止重定向和缓存。业务响应默认上限为 16 MiB，按 UTF-8 校验。合法协议错误由 SDK 解析，非协议错误按 HTTP 状态归一化。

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
