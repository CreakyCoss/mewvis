# 原始附件存储契约

知识库元数据数据库和原始附件存储分别由接入方选择。例如，SQLite 可以搭配本地文件、阿里云 OSS、S3 兼容对象存储或自定义存储；更换数据库不应改变业务端的附件接口。

已实现 SDK 契约、协议校验、SQLite 附件生命周期、本地存储驱动、上传下载网关及清理机制。独立应用支持 PDF/TXT/Markdown 的上传、解析、入库、原件查看和重新解析。OSS/S3 与自定义存储只保留接口，指定这些供应商会明确返回 `NOT_SUPPORTED`，不会回退到本地存储。

## 配置与接入边界

自定义服务若只接收文件并返回任务，可使用[临时文件导入适配](knowledge-service.md#接入原始文件和查询接口)。暂存区在内存中校验并传递原件，交接后不再持有文件，长期保存由接收方负责。

内置 SQLite 服务在 SDK、直接创建服务和独立应用中都默认使用 `<directory>/originals`。通过 `config.attachmentStorage` 可指定其他原件目录，纯文本服务可设置 `config.files: false`。业务请求不接受目录、Bucket、对象 Key、供应商配置或长期凭据。

```ts
import {
  parseKnowledgeAttachmentStorageConfiguration,
  parseKnowledgeProviderConfiguration,
} from "@mewvis/knowledge-service/configuration";

// 仅校验并冻结配置，不创建目录或连接云服务。
const local = parseKnowledgeAttachmentStorageConfiguration({
  kind: "local",
  storageId: "originals-v1",
  directory: "/caller/owned/originals",
});

const oss = parseKnowledgeAttachmentStorageConfiguration({
  kind: "object-storage",
  storageId: "originals-v1",
  provider: "aliyun-oss",
  bucket: "knowledge-originals",
  region: "cn-hangzhou",
  prefix: "knowledge/",
  credentialRef: "oss-credentials",
});

const s3 = parseKnowledgeAttachmentStorageConfiguration({
  kind: "object-storage",
  storageId: "originals-v2",
  provider: "s3-compatible",
  bucket: "knowledge-originals",
  endpoint: "https://objects.example",
  credentialRef: "s3-credentials",
  options: { forcePathStyle: true },
});

const custom = parseKnowledgeAttachmentStorageConfiguration({
  kind: "custom",
  storageId: "originals-v3",
  provider: "caller-storage",
  credentialRef: "custom-storage-credentials",
  options: { namespace: "project-a" },
});

const configuration = parseKnowledgeProviderConfiguration({
  provider: "builtin",
  config: { directory: "/caller/owned/metadata", attachmentStorage: local },
});
```

`storageId` 是持久化存储绑定，不是业务授权。SQLite 已记录并核对本地 `storageId` 和规范化目录的绑定，禁止更改目录、Bucket 或前缀后把旧附件悄悄指向另一个位置；切换位置需要明确的数据移动流程。`options` 只保存非秘密参数，凭据通过 `credentialRef` 交给调用方解析。

`provider: "mewvis"` 表示委托给完整的远端知识库服务，其附件存储和 Embedding 均由远端负责，因此不能同时传入本地 `attachmentStorage` 或 `embedding`。远端是否支持原件上传、下载，由能力发现决定。

## 业务接口

需要直接上传、下载时，可用 `KnowledgeConnection.attachments.upload` 和 `download`。

底层 `KnowledgeClient.attachments` 直接定义在 SDK 的 `index.ts`，通过现有 Transport 调用：

| 方法             | 语义                                                                  |
| ---------------- | --------------------------------------------------------------------- |
| `list`           | 按知识库分页列出可访问的附件                                          |
| `get`            | 读取元数据，不返回原始字节或存储路径                                  |
| `createUpload`   | 提交文件名、类型、大小和 SHA-256，创建 pending 附件并申请短期上传凭证 |
| `completeUpload` | 校验实际字节，发布 ready 附件                                         |
| `abortUpload`    | 放弃未完成的上传并安排清理；不能用于删除 ready 附件                   |
| `createDownload` | 对 ready 附件重新授权，申请短期下载凭证                               |
| `delete`         | 删除无文档或待执行任务引用的附件；仍被引用时返回 `CONFLICT`           |

所有操作都显式包含 `knowledgeBaseId`，读取、完成、放弃、下载和删除还包含 `attachmentId`。服务端必须同时检查附件所属库、调用者授权和上传会话身份；持有附件 ID 不等于有权访问。pending 会话应受创建者身份约束，列表也遵循同一规则。

`createUpload / completeUpload / abortUpload / delete` 支持既有幂等键契约。下载授权是读取操作，不接受幂等键。SDK 不自动重试、轮询、计算摘要、传输文件或刷新凭证。原上传凭证过期后不能自动重放写入，需由上层明确处理会话和重新申请。

附件元数据包含名称、类型、字节数、完整文件 SHA-256、pending/ready 状态和时间。上传结果核对知识库及提交的文件信息；其他结果核对知识库和附件 ID。分页拒绝跨库结果、重复附件 ID 和超出请求页大小的结果。

## 上传与文档关联

导入层计算原件摘要与大小，申请上传凭证并在独立通道传输。完成上传后按能力选择是否预览，提交时只传附件引用。服务在任务中解析原件并维护文档关联。

以下示例适用于配置本地附件存储的 SQLite 服务；`transferBytes` 由接入方通过 `createAttachmentGateway(access)` 或独立应用的 HTTP 文件入口实现：

```ts
import type {
  KnowledgeClient,
  KnowledgeAttachmentTransfer,
} from "@mewvis/knowledge-sdk";

declare const knowledge: KnowledgeClient;
declare const file: File;
declare const sha256: string; // 导入层计算的完整原件摘要。
declare const transferBytes: (
  target: KnowledgeAttachmentTransfer<"PUT">,
  file: Blob,
) => Promise<void>;

const upload = await knowledge.attachments.createUpload({
  knowledgeBaseId: "base-a",
  fileName: file.name,
  mediaType: file.type || "application/octet-stream",
  sizeBytes: file.size,
  sha256,
});
await transferBytes(upload.transfer, file);
const original = await knowledge.attachments.completeUpload({
  knowledgeBaseId: "base-a",
  attachmentId: upload.attachment.id,
});
const job = await knowledge.documents.importFiles({
  knowledgeBaseId: "base-a",
  attachmentIds: [original.id],
  duplicatePolicy: "skip",
});
```

`source.uri` 仍然只是被动来源描述，不代表存储位置或下载地址。`source.attachmentId` 在文档、片段和检索证据中沿用同一契约，服务需验证它属于同一知识库且已 ready。同一原件可以被同库多个文档引用。

上传成功不等于文本入库成功，也不代表文件已被解析。对象存储适配器不负责 PDF/OCR/清洗/分块。

## 字节传输与发布

文件不作为 Base64、字节数组或本机路径进入 JSON RPC。短期传输授权有两种形式：

- `http` 包含签名 URL、固定 GET/PUT 方法、必要请求头和过期时间。浏览器直接访问文件服务。
- `host`：交给调用方已认证二进制桥接处理的不透明短期 token，适合桌面宿主等接入。

授权必须限制附件、对象、操作及有效期。SDK 只返回凭证，不自动访问 URL。直传 URL 可能包含对象定位信息，但业务端不能以任意对象 Key 替代授权。URL、请求头和 token 都是临时秘密，不写入文档、片段、检索结果或普通日志。下载时重新申请，不把过期地址作为 `source.uri` 保存。

内置本地原件使用 `host`。自定义实现或已注册适配器可以只签发 `http` 授权，无需实现 `bytes` 网关。受信任的服务启动配置通过 `transferOrigins` 指定直传来源。下面的转发实例允许上游签发指向指定文件服务的直传授权。

```json
{
  "provider": "mewvis",
  "config": {
    "endpoint": "https://knowledge.example/api/knowledge",
    "credentialRef": "TEAM_KNOWLEDGE_TOKEN",
    "transferOrigins": ["https://files.example"]
  }
}
```

- `mewvis` 和注册时声明 `allowTransferOrigins: true` 的服务商支持 `config.transferOrigins`。原服务和转发层分别核验来源。默认禁止直传，网页临时连接不能增加授权。只允许完整且规范化的 HTTPS 来源，HTTP 仅允许回环地址。不得带路径、查询、通配符或凭据。
- 服务端拒绝过期授权和来源不符的 URL。协议校验传输方向及请求头，拒绝 Cookie、宿主专用头及重复头名。签名由文件服务验证。
- 浏览器发起直传时仅使用授权提供的请求头，不附加宿主令牌、连接信息、Cookie 或来源页面地址，不跟随重定向。文件服务须允许页面来源的跨域访问及预检，允许 GET、PUT 和签名所需的请求头。嵌入页面的 CSP 也需允许该来源。
- 上传确认要核对大小和 SHA-256，下载时也按元数据验证原件后才交给查看器。直传失败不会改走宿主通道。

预签名上传必须指向暂存对象，不能指向 ready 原件，否则校验完成后仍可能被覆盖。本地服务将暂存字节发布为独立、不可变的最终对象，在写入过程中校验大小和摘要，再提交 ready 元数据。仅相信客户端声明、对象自定义元数据或 ETag 不足以完成 SHA-256 校验。

## 服务端适配接口

核心定义位于 `packages/knowledge/service/providers/builtin/attachments/index.ts`，通过 `@mewvis/knowledge-service` 和 `/attachments` 导出类型：

| 接口                                  | 职责                                                                          |
| ------------------------------------- | ----------------------------------------------------------------------------- |
| `KnowledgeAttachmentStorage`          | `probe / stat / put / get / delete / close`，流式处理原始字节                 |
| `KnowledgeAttachmentStorageFactory`   | 根据 kind/provider 和调用方凭据解析器创建适配器；未知驱动返回 `NOT_SUPPORTED` |
| `KnowledgeAttachmentTransferProvider` | 可选的直接上传、下载授权；本地存储也可由宿主单独提供二进制桥接                |

Key 由服务生成，不来自原始文件名或业务请求。适配器负责字节完整性、未完成写入不可见、同 Key 的不可变语义和取消资源释放；删除不存在对象是幂等成功。提供方错误需转换为知识库错误，不回传上游正文、密钥或真实路径。`close()` 只释放实例资源，不删除数据。

元数据、引用、权限、会话和清理重试由知识库服务负责。运行时工厂目前仅装配本地驱动，其他配置明确拒绝；`KnowledgeAttachmentStorageFactory` 为后续扩展保留类型约定。

## 生命周期与清理

- pending 附件不可下载或关联文档；完成上传需可幂等重试，完成与放弃的竞态需要明确终态。
- 导入入队时固定附件引用，删除同时检查已发布文档和待执行任务，防止后台入库期间原件被清除。
- 文档替换成功后释放旧引用。无引用原件是否保留由独立策略决定，不能删除其他文档仍在使用的附件。
- 数据库和对象存储不能假装在同一原子事务中提交，需要持久化清理与恢复记录，处理上传失败、对象已写入但元数据未提交、删除失败和进程退出。
- 默认上传会话 1 小时过期；ready 原件无引用满 24 小时后清理。可通过 `serviceOptions.attachments` 调整大小、会话期限和保留时间。服务每 30 秒及启动、关闭、附件变更时检查清理；删除失败的对象 Key 持久化，后续重试。
- 弹窗移除、取消和解析失败时主动放弃或删除待导入原件；崩溃、断网、导入失败或跳过重复资料遗留的无引用原件由保留策略回收。
- 删除只处理模块保存的原件副本，不能跟随 `source.uri` 删除调用方原始来源。
- 删除知识库会级联删除附件元数据并记录字节清理任务；删除文档或替换后无引用的原件遵循保留策略。宿主接入暂未实现。

## 验证

运行 `pnpm test:knowledge`。测试覆盖 SDK 协议、本地字节完整性、身份与知识库授权、不可变写入、引用保护、删除清理、重启持久化、PDF 分页提取与重新解析、无文字/加密/损坏文件及 HTTP 权限。OSS/S3 和其他存储未实现或联调。
