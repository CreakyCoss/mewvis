import { randomUUID } from "node:crypto";
import {
  serviceMethodKey,
  serviceMethodSchema,
  serviceRequestSchema,
  type Json,
} from "@mewvis/plugin-contracts";
import { IssuedReferences, type ReadClient } from "@mewvis/plugin-host";
import { ServiceError } from "../../shared/validation.js";

type Document = { script: string; style: string };
type PageBinding = {
  applicationId: string;
  method: string;
  document: Document;
  current(): Promise<boolean>;
  grant(resources: readonly string[]): void;
  connect(issued: IssuedReferences): ReadClient<Json>;
  revoke(): void;
};
type Frame = {
  applicationId: string;
  clients: Map<string, ReadClient<Json>>;
  pending: number;
};

const rejected = (code: "REVOKED" | "DENIED" | "INVALID_REQUEST") => ({
  ok: false as const,
  code,
  retryable: false,
  message: {
    REVOKED: "页面连接已失效",
    DENIED: "未授权",
    INVALID_REQUEST: "请求无效",
  }[code],
});

/** Bind the actual loaded document, never an identity supplied by a sandbox message. */
export class ServiceFrames {
  private readonly pages = new Set<PageBinding>();
  private readonly frames = new Map<string, Frame>();

  has(applicationId: string, method: string) {
    return [...this.pages].some(
      (page) => page.applicationId === applicationId && page.method === method,
    );
  }

  register(binding: PageBinding) {
    for (const page of this.pages) {
      if (
        page.applicationId === binding.applicationId &&
        page.method === binding.method
      )
        throw new ServiceError(
          409,
          "DUPLICATE_PAGE_BINDING",
          "页面已登记该服务",
        );
    }
    this.pages.add(binding);
    return Object.freeze({
      grant: (resources: readonly string[]) => {
        if (!this.pages.has(binding))
          throw new ServiceError(409, "PLUGIN_REVOKED", "页面登记已失效");
        binding.grant(resources);
      },
      revoke: binding.revoke,
      close: () => this.remove(binding),
    });
  }

  private remove(page: PageBinding) {
    if (!this.pages.delete(page)) return;
    page.revoke();
    this.disconnectMethod(page.method, page.applicationId);
  }

  invalidate(applicationId: string) {
    for (const page of this.pages)
      if (page.applicationId === applicationId) this.remove(page);
  }

  unregister(method: string) {
    for (const page of this.pages)
      if (page.method === method) this.remove(page);
  }

  disconnectMethod(method: string, applicationId?: string) {
    for (const [token, frame] of this.frames) {
      if (applicationId && frame.applicationId !== applicationId) continue;
      frame.clients.get(method)?.close();
      frame.clients.delete(method);
      if (!frame.clients.size) this.frames.delete(token);
    }
  }

  async attach(applicationId: string, document: Document) {
    const clients = new Map<string, ReadClient<Json>>();
    const issued = new IssuedReferences();
    const pages = [...this.pages].filter(
      (page) => page.applicationId === applicationId,
    );
    const current = await Promise.all(
      pages.map((page) => page.current().catch(() => false)),
    );
    for (const [index, page] of pages.entries()) {
      if (!this.pages.has(page)) continue;
      if (
        !current[index] ||
        page.document.script !== document.script ||
        page.document.style !== document.style
      ) {
        this.remove(page);
        continue;
      }
      clients.set(page.method, page.connect(issued));
    }
    if (!clients.size) return document;
    const serviceConnection = randomUUID();
    this.frames.set(serviceConnection, { applicationId, clients, pending: 0 });
    return { ...document, serviceConnection };
  }

  supports(token: string, raw: unknown) {
    const method = serviceMethodSchema.safeParse(raw);
    return (
      method.success &&
      (this.frames
        .get(token)
        ?.clients.get(serviceMethodKey(method.data))
        ?.supports(method.data) ??
        false)
    );
  }

  async read(token: string, raw: unknown, signal?: AbortSignal) {
    const frame = this.frames.get(token);
    if (!frame) return rejected("REVOKED");
    const request = serviceRequestSchema.safeParse(raw);
    if (!request.success || frame.pending >= 4)
      return rejected("INVALID_REQUEST");
    const client = frame.clients.get(serviceMethodKey(request.data));
    if (!client) return rejected("DENIED");
    frame.pending++;
    try {
      return await client.call(request.data, signal);
    } finally {
      frame.pending--;
    }
  }

  disconnect(token: string) {
    const frame = this.frames.get(token);
    this.frames.delete(token);
    if (frame) for (const client of frame.clients.values()) client.close();
  }
}
