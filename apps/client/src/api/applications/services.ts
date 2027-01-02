import { invokeNode, requestBackend } from "@/transport/http";

// The connection belongs to this parent document. Only data crosses the sandbox port.
export function createApplicationServiceBridge(connection: string) {
  const pending = new Map<string, AbortController>();
  let port: MessagePort | undefined;
  let disposed = false;

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    window.removeEventListener("pagehide", dispose);
    port?.close();
    for (const controller of pending.values()) controller.abort();
    pending.clear();
    void requestBackend("commands/disconnect_application_services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ connection }),
      keepalive: true,
    }).catch(() => {});
  };
  window.addEventListener("pagehide", dispose);

  const attach = (channel: MessagePort) => {
    if (disposed || port) return channel.close();
    port = channel;
    channel.onmessage = ({ data }) => {
      if (data?.type === "close") return dispose();
      const { id, type, request } = data ?? {};
      if (typeof id !== "string" || !id || id.length > 128) return;
      if (type === "cancel") return pending.get(id)?.abort();
      if ((type !== "supports" && type !== "read") || pending.has(id)) return;
      const reply = (result: unknown) => {
        if (!disposed) channel.postMessage({ id, result });
      };
      const fail = (code: string, message: string) =>
        reply(type === "supports" ? false : { ok: false, code, message, retryable: false });
      if (pending.size >= 4) return fail("INVALID_REQUEST", "服务请求过多");
      try {
        if (
          !request ||
          typeof request !== "object" ||
          Array.isArray(request) ||
          new TextEncoder().encode(JSON.stringify(request)).length > 256 * 1024
        )
          return fail("INVALID_REQUEST", "服务请求过大或格式无效");
      } catch {
        return fail("INVALID_REQUEST", "服务请求必须是 JSON");
      }
      const controller = new AbortController();
      pending.set(id, controller);
      const operation =
        type === "supports"
          ? invokeNode("supports_application_service", { connection, method: request }, controller.signal)
          : invokeNode("read_application_service", { connection, request }, controller.signal);
      void operation.then(reply, () => fail("UNAVAILABLE", "服务连接不可用")).finally(() => pending.delete(id));
    };
  };
  return { attach, dispose };
}
