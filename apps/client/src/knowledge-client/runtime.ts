import { Knowledge, KnowledgeError, type KnowledgeWorkspace } from "@mewvis/knowledge-sdk";
import { create } from "zustand";
import {
  readConnection,
  readService,
  saveService,
  serviceAddress,
  type ExternalSettings,
  type KnowledgeServiceStatus,
  type KnowledgeSettings,
} from "./settings";

interface State {
  service?: KnowledgeServiceStatus;
  phase: "loading" | "disconnected" | "connecting" | "connected" | "error";
  client?: KnowledgeWorkspace;
  error?: string;
}

export const useKnowledgeClient = create<State>(() => ({ phase: "loading" }));
const state = useKnowledgeClient.getState;
const update = useKnowledgeClient.setState;
let pending: Promise<void> | undefined;
let controller: AbortController | undefined;
let reading: Promise<void> | undefined;

export function knowledgeError(error: unknown) {
  if (error instanceof KnowledgeError) {
    if (error.code === "UNAUTHENTICATED") return "服务认证失败，请检查访问令牌。";
    if (error.code === "TRANSPORT_ERROR" || error.code === "TIMEOUT")
      return "无法连接知识库，请检查服务地址、运行状态和允许访问的来源。";
  }
  return error instanceof Error ? error.message : "无法连接知识库服务。";
}

function release() {
  controller?.abort();
  controller = undefined;
  pending = undefined;
  void state().client?.close();
}

async function open(sessionId: string, signal: AbortSignal) {
  try {
    const connection = await readConnection(sessionId);
    if (signal.aborted) return;
    const client = await Knowledge.connect({
      ...connection,
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    });
    if (signal.aborted) return client.close();
    update({ phase: "connected", client, error: undefined });
  } catch (error) {
    if (!signal.aborted) {
      controller = undefined;
      update({ phase: "error", error: knowledgeError(error) });
    }
  }
}

// A port can be reused. Only a matching service session may reuse the SDK workspace.
export function applyServiceStatus(service: KnowledgeServiceStatus) {
  reading = undefined;
  const { sessionId, error } = service;
  if (sessionId && state().service?.sessionId === sessionId && controller) {
    update({ service, phase: state().client ? "connected" : "connecting", error: undefined });
    return;
  }
  release();
  if (sessionId) {
    controller = new AbortController();
    pending = open(sessionId, controller.signal);
  }
  update({ service, client: undefined, error, phase: error ? "error" : sessionId ? "connecting" : "disconnected" });
}

export function refreshKnowledgeClient() {
  const request = readService().then(
    (service) => {
      if (reading === request) applyServiceStatus(service);
    },
    (error) => {
      if (reading !== request) return;
      reading = undefined;
      update({ phase: "error", error: knowledgeError(error) });
    },
  );
  reading = request;
  return request;
}

/** All callers share one workspace. Only the application lifecycle closes it. */
export async function getKnowledgeClient(): Promise<KnowledgeWorkspace> {
  if (!state().service && !reading) void refreshKnowledgeClient();
  while (reading) await reading;
  await pending;
  const { client, error } = state();
  if (!client) throw new Error(error ?? "知识库服务未连接。");
  return client;
}

export function closeKnowledgeClient() {
  reading = undefined;
  release();
  update({ service: undefined, client: undefined, phase: "loading", error: undefined });
}

export function reportKnowledgeFailure(client: KnowledgeWorkspace, error: unknown) {
  if (client !== state().client) return;
  release();
  update({ client: undefined, phase: "error", error: knowledgeError(error) });
}

export async function saveKnowledgeSettings(input: KnowledgeSettings) {
  applyServiceStatus(await saveService(input));
}

export async function testKnowledgeConnection(input: ExternalSettings) {
  const endpoint = serviceAddress(input.endpoint);
  const service = state().service;
  let token = input.token;
  if (
    token === undefined &&
    service?.settings.mode === "external" &&
    service.settings.endpoint === endpoint &&
    service.sessionId
  ) {
    token = (await readConnection(service.sessionId)).token;
  }
  const probe = await Knowledge.connect({ endpoint, token, signal: AbortSignal.timeout(10000) });
  await probe.close();
}
