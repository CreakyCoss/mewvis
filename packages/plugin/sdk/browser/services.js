// Embedded in the isolated application document. Keep this factory closed over only its port.
export function createApplicationServiceClient(port) {
  const pending = new Map();
  let serial = 0;
  const failure = (code, message) => ({
    ok: false,
    code,
    message,
    retryable: code === "TIMEOUT",
  });
  const send = (type, method, input, signal) =>
    new Promise((resolve) => {
      const id = String(++serial);
      const finish = (result) => {
        if (!pending.delete(id)) return;
        clearTimeout(timer);
        signal?.removeEventListener("abort", cancel);
        resolve(type === "supports" ? result === true : result);
      };
      const stop = (reason) => {
        port.postMessage({ id, type: "cancel" });
        finish(reason);
      };
      const cancel = () => stop(failure("CANCELLED", "调用已取消"));
      const timer = setTimeout(
        () => stop(failure("TIMEOUT", "服务响应超时")),
        65000,
      );
      pending.set(id, finish);
      if (signal?.aborted) return cancel();
      signal?.addEventListener("abort", cancel, { once: true });
      try {
        const request =
          type === "supports" ? method : { ...method, requestId: id, input };
        port.postMessage({ id, type, request });
      } catch {
        finish(failure("INVALID_REQUEST", "请求无法传输"));
      }
    });
  port.onmessage = ({ data }) => pending.get(data.id)?.(data.result);
  return Object.freeze({
    supports: (method) => send("supports", method),
    read: (method, input, options) =>
      send("read", method, input, options?.signal),
  });
}
