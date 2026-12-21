import { waitForShared } from "./wait";
import { Knowledge, KnowledgeError, type KnowledgeWorkspace } from "@mewvis/knowledge-sdk";
import { listen } from "@/transport";
import {
  controlService,
  readConnection,
  readService,
  saveService,
  serviceAddress,
  type ExternalSettings,
  type KnowledgeServiceStatus,
  type KnowledgeSettings,
} from "./service";

interface ConnectionState {
  service?: KnowledgeServiceStatus;
  phase: "loading" | "disconnected" | "connecting" | "connected" | "error";
  client?: KnowledgeWorkspace;
  error?: string;
}

export function knowledgeError(error: unknown) {
  if (error instanceof KnowledgeError) {
    if (error.code === "UNAUTHENTICATED") return "服务认证失败，请检查访问令牌。";
    if (error.code === "TRANSPORT_ERROR" || error.code === "TIMEOUT")
      return "无法连接知识库，请检查服务地址、运行状态和允许访问的来源。";
  }
  return error instanceof Error ? error.message : "无法连接知识库服务。";
}

export async function testConnection(service: KnowledgeServiceStatus, input: ExternalSettings) {
  const endpoint = serviceAddress(input.endpoint);
  let token = input.token;
  if (
    token === undefined &&
    service.settings.mode === "external" &&
    service.settings.endpoint === endpoint &&
    service.sessionId
  ) {
    token = (await readConnection(service.sessionId)).token;
  }
  const probe = await Knowledge.connect({ endpoint, token, signal: AbortSignal.timeout(10000) });
  await probe.close();
}

// 宿主窗口持有服务订阅。页面切换只增减状态监听器，服务切换才替换 SDK 会话。
interface HostConnection {
  updates: Promise<void>;
  unsubscribe?: Promise<(() => void) | undefined>;
}

let host: HostConnection | undefined;
let session: { id: string; controller: AbortController; ready: Promise<void> } | undefined;
let state: ConnectionState = { phase: "loading" };
const listeners = new Set<() => void>();

function publish(next: ConnectionState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function release() {
  session?.controller.abort();
  session = undefined;
  void state.client?.close();
}

async function connect(sessionId: string, signal: AbortSignal) {
  try {
    const options = await readConnection(sessionId);
    if (signal.aborted) return;
    const client = await Knowledge.connect({
      ...options,
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
      onUnauthenticated() {
        if (signal.aborted) return;
        release();
        publish({ service: state.service, phase: "error", error: "服务认证已失效，请检查访问令牌。" });
      },
    });
    if (signal.aborted) return client.close();
    publish({ service: state.service, client, phase: "connected" });
  } catch (error) {
    if (signal.aborted) return;
    release();
    publish({ service: state.service, phase: "error", error: knowledgeError(error) });
  }
}

function apply(service: KnowledgeServiceStatus) {
  const { sessionId } = service;
  // 同一会话的状态通知可能在 SDK 握手期间到达，继续等同一次连接。
  if (session && sessionId === session.id) {
    publish({ ...state, service });
    return;
  }
  release();
  if (!sessionId) {
    publish({ service, phase: service.error ? "error" : "disconnected", error: service.error });
    return;
  }
  const controller = new AbortController();
  session = { id: sessionId, controller, ready: connect(sessionId, controller.signal) };
  publish({ service, phase: "connecting" });
}

async function waitForConnection(owner: HostConnection) {
  let current: Promise<void>;
  do {
    current = owner.updates;
    await current;
    if (owner !== host) return;
    await session?.ready;
  } while (current !== owner.updates);
}

// 按顺序处理宿主命令和变更通知，避免上次保存的通知覆盖本次启动结果。
// 只排队宿主请求。切换服务时可以立即取消还未完成的 SDK 连接。
function sync(command?: () => Promise<KnowledgeServiceStatus>) {
  const owner = host;
  if (!owner) return Promise.resolve();
  owner.unsubscribe ??= listen("knowledge_service_changed", () => {
    if (owner === host) void sync();
  }).catch(() => {
    // 事件流首次连接失败时仍可读取服务状态，下次刷新时恢复订阅。
    owner.unsubscribe = undefined;
    return undefined;
  });
  const task = owner.updates.then(async () => {
    if (owner !== host) return;
    let service: KnowledgeServiceStatus;
    try {
      service = await (command ?? readService)();
    } catch (error) {
      if (command) throw error;
      if (owner !== host) return;
      release();
      publish({ service: state.service, phase: "error", error: knowledgeError(error) });
      return;
    }
    if (owner === host) apply(service);
  });
  // 失败的写操作只向发起方报错，后续刷新仍可执行。
  owner.updates = task.catch(() => {});
  return task.then(() => waitForConnection(owner));
}

function initialize() {
  if (!host) {
    host = { updates: Promise.resolve() };
    if (typeof window !== "undefined") window.addEventListener("pagehide", onPageHide);
  }
  if (!host.unsubscribe) void sync();
  return host;
}

function onPageHide(event: PageTransitionEvent) {
  dispose();
  if (event.persisted) window.addEventListener("pageshow", initialize, { once: true });
}

function dispose() {
  if (typeof window !== "undefined") {
    window.removeEventListener("pagehide", onPageHide);
    window.removeEventListener("pageshow", initialize);
  }
  void host?.unsubscribe?.then((stop) => stop?.());
  host = undefined;
  release();
  publish({ phase: "loading" });
}

if (import.meta.hot) import.meta.hot.dispose(dispose);

/** 共享客户端由宿主释放。业务调用方使用完毕后无需调用 close()。 */
export async function getKnowledgeClient(signal?: AbortSignal): Promise<KnowledgeWorkspace> {
  signal?.throwIfAborted();
  const owner = initialize();
  await waitForShared(waitForConnection(owner), signal);
  if (host !== owner) throw new KnowledgeError({ code: "ABORTED", message: "宿主已释放知识库连接。" });
  if (state.client) return state.client;
  throw new KnowledgeError({
    code: "UNAVAILABLE",
    message:
      state.error ?? (state.service?.settings.mode === "managed" ? "知识库服务尚未启动。" : "尚未配置知识库服务。"),
  });
}

export const knowledgeConnection = {
  getSnapshot: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener);
    initialize();
    return () => {
      listeners.delete(listener);
    };
  },
  refresh: () => sync(),
  save: (input: KnowledgeSettings) => sync(() => saveService(input)),
  control: (action: "start" | "stop" | "restart") => sync(() => controlService(action)),
  dispose,
};
