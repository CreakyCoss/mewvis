/** 底层 HTTP 监听器使用调用方提供的授权通道。 */
import type { IncomingMessage } from "node:http";
import type {
  KnowledgeTransport,
  KnowledgeAttachmentByteGateway,
} from "@mewvis/knowledge-sdk";
import { startHttpServer } from "./http.js";

export interface KnowledgeHttpServerOptions {
  /** 身份来自请求认证，而不是 RPC 参数。未认证时返回 null。 */
  readonly resolveTransport: (
    request: IncomingMessage,
    context: { readonly signal: AbortSignal },
  ) => KnowledgeTransport | null | Promise<KnowledgeTransport | null>;
  readonly host?: string;
  readonly port?: number;
  /** 默认 /api/knowledge。 */
  readonly rpcPath?: string;
  /** 仅服务模式省略；只提供目录中的网页与 assets，不暴露服务数据目录。 */
  readonly staticDirectory?: string;
  /** Exact origins allowed to embed the page. Does not enable cross-origin API access. */
  readonly frameOrigins?: readonly string[];
  /** Exact browser origins authorized for cross-origin SDK requests. */
  readonly clientOrigins?: readonly string[];
  readonly maxRequestBytes?: number;
  readonly requestTimeoutMs?: number;
  /** 反向代理等额外可信 Host / Origin；不支持通配符。 */
  readonly allowedHosts?: readonly string[];
  readonly allowedOrigins?: readonly string[];
  readonly resolveAttachments?: (
    request: IncomingMessage,
    context: { readonly signal: AbortSignal },
  ) =>
    | KnowledgeAttachmentByteGateway
    | null
    | Promise<KnowledgeAttachmentByteGateway | null>;
  /** Optional, authenticated standalone control endpoint, separate from business RPC. */
  readonly authorizeManagement?: (request: IncomingMessage) => boolean;
  readonly manageConnections?: (
    input: unknown,
    signal: AbortSignal,
    origin?: string,
  ) => Promise<unknown>;
  readonly transferOrigins?: readonly string[];
}

export interface KnowledgeHttpServer {
  readonly url: string;
  readonly rpcEndpoint: string;
  readonly address: { readonly host: string; readonly port: number };
  /** 停止接收请求并中止在途请求；注入的服务由调用方关闭。 */
  close(): Promise<void>;
}

export function createKnowledgeHttpServer(
  options: KnowledgeHttpServerOptions,
): Promise<KnowledgeHttpServer> {
  return startHttpServer(options);
}

export { createKnowledgeHttpHandler } from "./http.js";
