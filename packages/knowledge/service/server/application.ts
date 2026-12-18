/** 装配实现和 HTTP 监听器，按需托管静态网页。 */
import { timingSafeEqual } from "node:crypto";
import { KnowledgeError } from "@mewvis/knowledge-sdk";
import { connectionSessions } from "./connections.js";
import { loadKnowledgeConfiguration } from "./configuration.js";
export {
  loadKnowledgeConfiguration,
  knowledgeEnvironmentCredentials,
} from "./configuration.js";
import {
  createKnowledgeService,
  resolveKnowledgeConfiguration,
  type KnowledgeRuntimeConfiguration,
  type KnowledgeService,
  type KnowledgeServiceOptions,
  type KnowledgeAccess,
} from "../index.js";
import {
  createKnowledgeHttpServer,
  type KnowledgeHttpServer,
} from "./index.js";

type ServiceSource = (
  | {
      readonly configuration: KnowledgeRuntimeConfiguration;
      readonly configurationFile?: never;
    }
  | { readonly configurationFile: string; readonly configuration?: never }
) & {
  /** Standalone management also requires an unrestricted loopback listener. */
  readonly manageConnections?: boolean;
  readonly serviceOptions?: KnowledgeServiceOptions;
};

export type KnowledgeServerOptions = ServiceSource & {
  readonly host?: string;
  readonly port?: number;
  readonly staticDirectory?: string;
  /** 非本机监听必须配置认证。浏览器在内存中保存访问令牌，不写入启动配置。 */
  readonly token?: string;
  readonly access?: KnowledgeAccess;
  readonly allowedHosts?: readonly string[];
  readonly allowedOrigins?: readonly string[];
};
export interface KnowledgeServer {
  readonly service: KnowledgeService;
  readonly server: KnowledgeHttpServer;
  close(): Promise<void>;
}

export async function startKnowledgeServer(
  options: KnowledgeServerOptions,
): Promise<KnowledgeServer> {
  const host = options.host ?? "127.0.0.1";
  const token = options.token;
  if (
    token !== undefined &&
    (!token.trim() || /[\s\u0000-\u001f\u007f]/.test(token))
  )
    throw new KnowledgeError({
      code: "INVALID_ARGUMENT",
      message:
        "The knowledge access token must be nonempty and contain no whitespace",
    });
  if (!["127.0.0.1", "localhost", "::1"].includes(host) && !token)
    throw new KnowledgeError({
      code: "INVALID_ARGUMENT",
      message:
        "A knowledge access token is required for non-loopback listeners",
    });
  const { service, delegated } = await openService(options);
  const sessions = connectionSessions(
    service,
    delegated,
    Boolean(
      options.manageConnections &&
      options.staticDirectory &&
      !options.access &&
      !options.allowedOrigins?.length &&
      !options.allowedHosts?.length &&
      ["127.0.0.1", "localhost", "::1"].includes(host),
    ),
    options.serviceOptions,
  );
  try {
    const access = options.access ?? { subjectId: "standalone" };
    const primary = service.createTransport(access);
    const selected = (request: import("node:http").IncomingMessage) =>
      sessions.select(
        request.headers["x-knowledge-connection"],
        request.headers["x-knowledge-forwarded"] !== undefined,
      );
    const expected = token ? Buffer.from(`Bearer ${token}`) : undefined;
    const authenticated = (request: {
      headers: { authorization?: string | undefined };
    }) => {
      if (!expected) return true;
      const actual = Buffer.from(request.headers.authorization ?? "");
      return (
        actual.length === expected.length && timingSafeEqual(actual, expected)
      );
    };
    const server = await createKnowledgeHttpServer({
      host,
      ...(options.port !== undefined ? { port: options.port } : {}),
      ...(options.staticDirectory
        ? { staticDirectory: options.staticDirectory }
        : {}),
      ...(options.allowedHosts ? { allowedHosts: options.allowedHosts } : {}),
      ...(options.allowedOrigins
        ? { allowedOrigins: options.allowedOrigins }
        : {}),
      manageConnections: sessions.manage,
      resolveTransport(request) {
        if (!authenticated(request)) return null;
        const target = selected(request);
        return target === service ? primary : target.createTransport(access);
      },
      resolveAttachments(request) {
        return authenticated(request)
          ? selected(request).createAttachmentGateway(access)
          : null;
      },
      ...(service.transferOrigins
        ? { transferOrigins: service.transferOrigins }
        : {}),
    });
    let closing: Promise<void> | undefined;
    return Object.freeze({
      service,
      server,
      close() {
        return (closing ??= (async () => {
          try {
            await server.close();
          } finally {
            await sessions.close();
            await service.close();
          }
        })());
      },
    });
  } catch (error) {
    await sessions.close();
    await service.close();
    throw error;
  }
}

async function openService(options: ServiceSource) {
  if (
    options.configurationFile !== undefined &&
    options.configuration !== undefined
  )
    throw new KnowledgeError({
      code: "INVALID_ARGUMENT",
      message: "请只提供一种知识库配置来源。",
    });
  const config =
    options.configurationFile !== undefined
      ? await loadKnowledgeConfiguration(options.configurationFile)
      : resolveKnowledgeConfiguration(options.configuration);
  if (config.provider === "builtin")
    return (await import("../providers/builtin/index.js")).openBuiltin(
      config,
      options.serviceOptions,
    );
  return {
    service: await createKnowledgeService(config, options.serviceOptions),
    delegated: config.provider === "mewvis",
  };
}

export {
  createKnowledgeHttpServer,
  createKnowledgeHttpHandler,
  type KnowledgeHttpServer,
  type KnowledgeHttpServerOptions,
} from "./index.js";
