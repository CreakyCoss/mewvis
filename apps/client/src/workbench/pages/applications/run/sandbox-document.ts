import { PRODUCT_NAMESPACE } from "@mewvis/product-config";
import type { ApplicationUiApplication, ApplicationUiDocument } from "@/api/applications";
import themeTokensCss from "design-system/tokens.css?raw";
import { applicationViewIdentity, createApplicationViewHost } from "@mewvis/plugin-sdk/views/runtime";
import { createApplicationServiceClient } from "@mewvis/plugin-sdk/browser";

// Only the bundled design system sees the applied settings for both modes.
export function isBundledDesignLab(app: ApplicationUiApplication) {
  return app.id === "@mewvis/design-system-lab" && app.source === "bundled";
}

// Export only public design-system tokens to applications.
const themeTokenNames = [...new Set([...themeTokensCss.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]))];
export const readApplicationTheme = () => {
  const root = document.documentElement;
  const computed = getComputedStyle(root);
  return {
    theme: root.classList.contains("dark") || root.dataset.theme === "dark" ? "dark" : "light",
    themeTokens: Object.fromEntries(themeTokenNames.map((name) => [name, computed.getPropertyValue(name).trim()])),
  };
};

const BRIDGE_SOURCE = String.raw`
(() => {
  const channel = "${PRODUCT_NAMESPACE}-app-ui-v1";
  const pending = new Map();
  let nextId = 1;
  let host = null;
  /* EMBEDDED_VIEWS */
  /* SERVICE_PORT */
  const previewListeners = new Set();
  const chatListeners = new Set();
  const headerListeners = new Set();
  let appliedThemeTokens = [];
  const applyTheme = (theme, tokens) => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.classList.toggle("dark", theme === "dark");
    appliedThemeTokens.forEach((name) => root.style.removeProperty(name));
    appliedThemeTokens = [];
    if (!tokens || typeof tokens !== "object") return;
    Object.entries(tokens).forEach(([name, value]) => {
      if (!/^--[\w-]+$/.test(name) || typeof value !== "string" || !value.trim()) return;
      root.style.setProperty(name, value);
      appliedThemeTokens.push(name);
    });
  };
  const applyViewport = (viewport) => {
    const root = document.documentElement;
    for (const edge of ["top", "right", "bottom", "left"]) {
      const value = viewport?.safeArea?.[edge];
      root.style.setProperty("--${PRODUCT_NAMESPACE}-safe-area-" + edge,
        (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0) + "px");
    }
  };
  const send = (message) => parent.postMessage({ channel, ...message }, "*");
  const api = Object.freeze({
    version: 1,
    ...(views ? { views } : {}),
    ...(services ? { services } : {}),
    header: Object.freeze({
      set(header) {
        const id = String(nextId++);
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error("应用顶栏请求超时")); }, 5000);
          pending.set(id, { resolve: (value) => { clearTimeout(timer); resolve(value); }, reject: (error) => { clearTimeout(timer); reject(error); } });
          send({ type: "header:set", id, header });
        });
      },
      subscribe(listener) { headerListeners.add(listener); return () => headerListeners.delete(listener); },
    }),
    writeClipboardText(text) {
      if (typeof text !== "string" || new TextEncoder().encode(text).byteLength > 256 * 1024) return Promise.reject(new Error("复制内容超过 256 KiB 或格式无效"));
      if (navigator.userActivation && !navigator.userActivation.isActive) return Promise.reject(new Error("复制需要用户操作"));
      const id = String(nextId++);
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject }); send({ type: "host:clipboard-write", id, text });
      });
    },
    files: Object.freeze({
      version: 1,
      get reveal() {
        if (!host?.capabilities?.revealFiles) return undefined;
        return (filePath) => {
          if (navigator.userActivation && !navigator.userActivation.isActive) return Promise.reject(new Error("打开目录需要用户操作"));
          const id = String(nextId++);
          return new Promise((resolve, reject) => {
            const timer = setTimeout(() => { pending.delete(id); reject(new Error("打开目录超时")); }, 10000);
            pending.set(id, { resolve: (value) => { clearTimeout(timer); resolve(value); }, reject: (error) => { clearTimeout(timer); reject(error); } });
            send({ type: "files:reveal", id, filePath });
          });
        };
      },
      subscribe(listener) { previewListeners.add(listener); return () => previewListeners.delete(listener); },
      request(request) {
        const id = String(nextId++);
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error("文件请求超时，请读取确认结果")); }, 30000);
          pending.set(id, { resolve: (value) => { clearTimeout(timer); resolve(value); }, reject: (error) => { clearTimeout(timer); reject(error); } });
          send({ type: "files:request", id, request });
        });
      },
    }),
    media: Object.freeze({
      version: 1,
      request(request) {
        const id = String(nextId++);
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error("媒体请求超时，请查询任务确认结果")); }, 30000);
          pending.set(id, { resolve: (value) => { clearTimeout(timer); resolve(value); }, reject: (error) => { clearTimeout(timer); reject(error); } });
          send({ type: "media:request", id, request });
        });
      },
    }),
    data: Object.freeze({
      version: 1,
      request(request) {
        const id = String(nextId++);
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error("应用数据请求超时，请重新读取确认结果")); }, ["workspaces.create", "workspaces.selectDirectory"].includes(request?.method) ? 75000 : 30000);
          pending.set(id, { resolve: (value) => { clearTimeout(timer); resolve(value); }, reject: (error) => { clearTimeout(timer); reject(error); } });
          send({ type: "data:request", id, request });
        });
      },
    }),
    chat: Object.freeze({
      request(request) {
        const id = String(nextId++);
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error("聊天宿主响应超时；请重新连接以确认状态")); }, 120000);
          pending.set(id, { resolve: (value) => { clearTimeout(timer); resolve(value); }, reject: (error) => { clearTimeout(timer); reject(error); } });
          send({ type: "chat:request", id, request });
        });
      },
      subscribe(listener) { chatListeners.add(listener); return () => chatListeners.delete(listener); },
    }),
    executeTool(toolName, args = {}) {
      if (typeof toolName !== "string" || !toolName) return Promise.reject(new Error("toolName must be a non-empty string"));
      const id = String(nextId++);
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        send({ type: "tool:execute", id, toolName, args });
      });
    },
    openExternal(url) {
      if (typeof url !== "string" || !url) return Promise.reject(new Error("url must be a non-empty string"));
      if (navigator.userActivation && !navigator.userActivation.isActive) {
        return Promise.reject(new Error("openExternal must be called from a user action"));
      }
      const id = String(nextId++);
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        send({ type: "host:open-external", id, url });
      });
    },
    getHost() {
      return host;
    },
  });
  Object.defineProperty(window, "${PRODUCT_NAMESPACE}Application", { value: api, enumerable: true });
  addEventListener("message", (event) => {
    if (event.source !== parent) return;
    const message = event.data;
    if (!message || message.channel !== channel) return;
    if (message.type === "files:preview-close") { previewListeners.forEach(listener=>listener(message.event)); return; }
    if (message.type === "chat:snapshot") { chatListeners.forEach((listener) => listener(message.event)); return; }
    if (message.type === "header:action" && message.action === "back") { headerListeners.forEach((listener) => listener(message.action)); return; }
    if (message.type === "host:init") {
      host = Object.freeze(message.host);
      applyTheme(host.theme, host.themeTokens);
      applyViewport(host.viewport);
      dispatchEvent(new CustomEvent("${PRODUCT_NAMESPACE}:ready", { detail: host }));
      return;
    }
    if (message.type === "host:theme") {
      if (host) host = Object.freeze({ ...host, theme: message.theme, themeTokens: message.themeTokens,
        ...(message.appearance ? { appearance: message.appearance } : {}) });
      applyTheme(message.theme, message.themeTokens);
      dispatchEvent(new CustomEvent("${PRODUCT_NAMESPACE}:theme", { detail: message.theme }));
      return;
    }
    if (message.type === "host:viewport") {
      if (host) host = Object.freeze({ ...host, viewport: message.viewport });
      applyViewport(message.viewport);
      dispatchEvent(new CustomEvent("${PRODUCT_NAMESPACE}:viewport", { detail: message.viewport }));
      return;
    }
    if (message.type !== "host:result" || typeof message.id !== "string") return;
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.error) request.reject(new Error(message.error));
    else request.resolve(message.result);
  });
  addEventListener("error", (event) => send({ type: "application:error", message: event.message || "Application UI script failed" }));
  addEventListener("unhandledrejection", (event) => send({ type: "application:error", message: String(event.reason?.message || event.reason || "Unhandled rejection") }));
  if (servicePort) parent.postMessage({channel,type:"application:ready"},"*",[servicePort.port2]);
  else send({ type: "application:ready" });
})();`;

const BASE_STYLE = `
:root { color-scheme: light; font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
:root[data-theme="dark"] { color-scheme: dark; }
* { box-sizing: border-box; }
html, body { min-height: 100%; margin: 0; }
body { background: transparent; color: CanvasText; }
button, input, textarea, select { font: inherit; }
`;

const escapeScript = (value: string) => value.replace(/<\/script/gi, "<\\/script");
const escapeStyle = (value: string) => value.replace(/<\/style/gi, "<\\/style");

export const sandboxDocument = (
  document: ApplicationUiDocument,
  chat?: ApplicationUiDocument,
  options: { embeddedViews?: boolean; fileResourceSource?: string; services?: boolean } = {},
) => `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; connect-src ${options.fileResourceSource ?? "'none'"}; form-action 'none'; frame-src ${options.embeddedViews ? "blob:" : "'none'"}; img-src data: blob: ${options.fileResourceSource ?? ""}; media-src ${options.fileResourceSource ?? "'none'"}; worker-src ${options.fileResourceSource ? "blob:" : "'none'"}; object-src 'none'; font-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline' ${options.fileResourceSource ? "blob:" : ""}" />
    <style>${escapeStyle(themeTokensCss)}${chat ? escapeStyle(chat.style) : ""}${chat ? "html, body { height: 100%; margin: 0; }" : escapeStyle(BASE_STYLE)}${escapeStyle(document.style)}</style>
  </head>
  <body>
    <script>${escapeScript(
      BRIDGE_SOURCE.replace(
        "/* EMBEDDED_VIEWS */",
        options.embeddedViews
          ? `const views = (${createApplicationViewHost.toString()})({ getTheme: () => host, identity: ${JSON.stringify(applicationViewIdentity)} });`
          : "const views = null;",
      ).replace(
        "/* SERVICE_PORT */",
        options.services
          ? `const servicePort = new MessageChannel();
             const services = (${createApplicationServiceClient.toString()})(servicePort.port1);
             addEventListener("pagehide", () => servicePort.port1.postMessage({type:"close"}), {once:true});`
          : "const servicePort = null, services = null;",
      ),
    )}</script>
    ${chat ? `<script>${escapeScript(chat.script)}</script>` : ""}
    <script>${escapeScript(document.script)}\n//# sourceURL=${PRODUCT_NAMESPACE}-app-ui.js</script>
  </body>
</html>`;
