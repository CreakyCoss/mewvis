/**
 * 知识库服务的可信启动入口。业务侧只需使用返回的 SDK 或已授权的连接。
 *
 * @example
 * const sdk = createServiceSDK();
 * const kb = await sdk.connect({ provider: "builtin", config: { directory } });
 * try { console.log(await kb.bases.list()); } finally { await kb.close(); }
 */
import type {
  KnowledgeAttachmentByteGateway,
  KnowledgeClient,
  KnowledgeMethod,
  KnowledgeConnectionOptions,
  KnowledgeProviderDescriptor,
  KnowledgeProvider,
  KnowledgeMetadata,
  KnowledgeDriver,
  KnowledgeSDK,
  KnowledgeTextDocument,
  KnowledgeTransport,
} from "@mewvis/knowledge-sdk";
import { createKnowledgeSDK } from "@mewvis/knowledge-sdk";
import { registry } from "./providers/registry.js";

/** 注册项声明连接表单与实例工厂。只在选中服务商后才加载实现。 */
export interface ServiceProvider extends KnowledgeProviderDescriptor {
  readonly allowBrowserConnections?: boolean;
  /** 同协议转发时阻止循环代理。 */
  readonly forwardsRequests?: boolean;
  /** 可由可信配置中的 credentialRef 替代的 writeOnly 字段。 */
  readonly credentialField?: string;
  /** 服务端配置可额外声明允许直传的来源。 */
  readonly allowTransferOrigins?: boolean;
  readonly supportsDemo?: boolean;
  /** 校验部署专用字段，解析相对目录。不会收到来自网页的参数。 */
  readonly parseDeployment?: (
    config: KnowledgeMetadata,
    directory?: string,
  ) => KnowledgeMetadata;
  /** 从已校验的部署配置中获取嵌套凭据引用，例如内置向量模型的凭据。 */
  readonly credentialReference?: (
    config: KnowledgeMetadata,
  ) => string | undefined;
  /** 每个连接创建一个独立实例。声明了 credentialField 时，通过 context.credential 取值。 */
  readonly create: (
    config: KnowledgeMetadata,
    context: ProviderContext,
  ) =>
    | KnowledgeProvider
    | KnowledgeService
    | Promise<KnowledgeProvider | KnowledgeService>;
}

export interface ProviderContext {
  readonly fetch: typeof globalThis.fetch;
  /** 每次请求可以重新获取当前连接绑定的凭据。 */
  readonly credential?: () => Promise<string>;
  readonly transferOrigins: readonly string[];
  /** 可信宿主注入的解析器、向量模型及资源限制。 */
  readonly resources: Omit<
    KnowledgeServiceOptions,
    "registry" | "resolveCredential" | "fetch"
  >;
}

export interface ProviderRegistry {
  readonly ids: readonly string[];
  get(id: string): ServiceProvider | undefined;
  with(...providers: ServiceProvider[]): ProviderRegistry;
  parse(input: unknown, directory?: string): KnowledgeConnectionOptions;
  create(
    connection: KnowledgeConnectionOptions,
    options?: KnowledgeServiceOptions,
  ): Promise<KnowledgeService>;
  drivers(options?: KnowledgeServiceOptions): readonly KnowledgeDriver[];
}

/** 在启动时装配一次。调用方可查询服务商，再通过 sdk.connect 创建各自的连接。 */
export function createServiceSDK(
  options: KnowledgeServiceOptions = {},
): KnowledgeSDK {
  return createKnowledgeSDK((options.registry ?? registry).drivers(options));
}

/** 按部署配置打开单个服务，可为不同身份创建授权通道。使用完毕后调用 close()。 */
export async function createKnowledgeService(
  connection: KnowledgeConnectionOptions,
  options: KnowledgeServiceOptions = {},
): Promise<KnowledgeService> {
  return (options.registry ?? registry).create(connection, options);
}

export interface KnowledgeServiceOptions {
  /** 当前环境的服务商注册表。 */
  readonly registry?: ProviderRegistry;
  /** 内置服务使用的文件解析器，恢复未完成任务时也会用到。 */
  readonly fileParser?: KnowledgeFileParser;
  /** 注入向量模型，与启动配置中的 embedding 互斥。 */
  readonly embedding?: KnowledgeEmbeddingProvider;
  readonly resolveCredential?: (reference: string) => string | Promise<string>;
  readonly fetch?: typeof globalThis.fetch;
  readonly chunking?: {
    readonly maxCharacters?: number;
    readonly overlapCharacters?: number;
  };
  readonly limits?: {
    readonly maxImportDocuments?: number;
    readonly maxDocumentCharacters?: number;
    readonly maxChunksPerBase?: number;
    readonly maxVectorSearchChunks?: number;
    readonly maxVectorSearchBytes?: number;
  };
  readonly attachments?: {
    readonly maxBytes?: number;
    readonly uploadExpiryMs?: number;
    readonly unreferencedRetentionMs?: number;
  };
}

/** 由可信调用方绑定身份和权限。 */
export interface KnowledgeAccess {
  readonly subjectId: string;
  /** 省略表示可访问全部知识库，空数组表示无访问权限。 */
  readonly knowledgeBaseIds?: readonly string[];
  readonly methods?: readonly KnowledgeMethod[];
}

export interface KnowledgeService extends KnowledgeClient {
  /** 浏览器直传允许的来源，仅在可信侧可见。 */
  readonly transferOrigins?: readonly string[];
  readonly transport: KnowledgeTransport;
  createTransport(access: KnowledgeAccess): KnowledgeTransport;
  createAttachmentGateway(
    access: KnowledgeAccess,
  ): KnowledgeAttachmentByteGateway;
  /** 停止工作线程，重新排队未完成任务并释放数据库资源。 */
  close(): Promise<void>;
}

export interface KnowledgeEmbeddingProvider {
  /** 向量空间的稳定标识，包含模型版本和输入格式，不含凭据。 */
  readonly signature: string;
  readonly dimensions?: number;
  embed(
    documents: readonly { readonly title: string; readonly text: string }[],
    context: {
      readonly purpose: "document" | "query";
      readonly signal: AbortSignal;
    },
  ): Promise<readonly (readonly number[])[]>;
}

export interface KnowledgeFileParser {
  readonly extensions: readonly string[];
  readonly maxBatchBytes: number;
  previewWarnings?(document: KnowledgeTextDocument): readonly string[];
  parse(
    fileName: string,
    bytes: Uint8Array,
    signal: AbortSignal,
  ): Promise<KnowledgeTextDocument>;
}

// 供实现扩展使用的适配器、导入和附件契约，具体实现由各自模块维护。
export type {
  KnowledgeAttachmentStorage,
  KnowledgeAttachmentStorageContext,
  KnowledgeAttachmentObjectInfo,
  KnowledgeAttachmentWrite,
  KnowledgeAttachmentObject,
  KnowledgeAttachmentTransferInput,
  KnowledgeAttachmentTransferProvider,
  KnowledgeAttachmentStorageFactory,
  KnowledgeAttachmentStorageFactoryContext,
} from "./providers/builtin/attachments/index.js";
export { createKnowledgeProviderService } from "./providers/adapter.js";
export {
  createKnowledgeSearchProvider,
  type KnowledgeSearchSource,
} from "./providers/search.js";
export type {
  KnowledgeFileIngestion,
  KnowledgeIngestionBatch,
  KnowledgeIngestionFile,
  KnowledgeIngestionJob,
} from "./providers/ingestion.js";
export { registry, createProviderRegistry } from "./providers/registry.js";
export { defineProvider } from "./providers/definition.js";
