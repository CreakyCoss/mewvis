/** 可信启动入口只负责注册和创建供应商。应用通过 SDK 连接已启动的服务。 */
import type {
  KnowledgeAttachmentByteGateway,
  KnowledgeClient,
  KnowledgeMethod,
  KnowledgeProviderConfig,
  KnowledgeProviderDescriptor,
  KnowledgeProvider,
  KnowledgeMetadata,
  KnowledgeTransport,
} from "@mewvis/knowledge-sdk";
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
  /** 校验受管连接的本地资源，不能在检查时创建数据文件。 */
  readonly checkLocalConfig?: (config: KnowledgeMetadata) => Promise<void>;
  /** 测试连接时只读统计已有库，不创建目录或启动服务。 */
  readonly countLocalBases?: (config: KnowledgeMetadata) => Promise<number>;
  /** 仅支持本地目录启动的服务商提供，供 CLI 的 --data 使用。 */
  readonly fromDataDirectory?: (directory: string) => KnowledgeMetadata;
  readonly supportsDemo?: boolean;
  /** 校验部署专用字段，解析相对目录。不会收到来自网页的参数。 */
  readonly parseDeployment?: (
    config: KnowledgeMetadata,
    directory?: string,
  ) => KnowledgeMetadata;
  /** 从已校验的部署配置中获取嵌套凭据引用，仅绑定到当前连接。 */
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
}

export interface ProviderRegistry {
  readonly ids: readonly string[];
  get(id: string): ServiceProvider | undefined;
  with(...providers: ServiceProvider[]): ProviderRegistry;
  parse(input: unknown, directory?: string): KnowledgeProviderConfig;
  create(
    connection: KnowledgeProviderConfig,
    options?: KnowledgeServiceOptions,
  ): Promise<KnowledgeService>;
  /** 可序列化的公开描述，不包含工厂和部署配置。 */
  readonly descriptors: readonly KnowledgeProviderDescriptor[];
}

/** 按部署配置打开单个服务，可为不同身份创建授权通道。使用完毕后调用 close()。 */
export async function createKnowledgeService(
  connection: KnowledgeProviderConfig,
  options: KnowledgeServiceOptions = {},
): Promise<KnowledgeService> {
  return (options.registry ?? registry).create(connection, options);
}

export interface KnowledgeServiceOptions {
  /** 当前环境的服务商注册表。 */
  readonly registry?: ProviderRegistry;
  readonly resolveCredential?: (reference: string) => string | Promise<string>;
  readonly fetch?: typeof globalThis.fetch;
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
  /** 关闭连接并释放当前实例持有的资源。 */
  close(): Promise<void>;
}

// 通用的协议适配、检索和文件导入接口。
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
