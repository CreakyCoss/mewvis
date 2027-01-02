import { APP_DISPLAY_NAME, PRODUCT_KEYS, productId } from "@mewvis/product-config";
export { createApplicationServiceClient } from "./services.js";
/** Browser entry: the authenticated sandbox supplies the actual transport. */
export function getApplicationHost() {
  const host = globalThis[PRODUCT_KEYS.applicationGlobal];
  if (!host || host.version !== 1)
    throw new Error(
      `当前页面未连接 ${APP_DISPLAY_NAME} 应用宿主，请在 ${APP_DISPLAY_NAME} 或应用开发预览中打开`,
    );
  return host;
}

function readAppearance() {
  const host = getApplicationHost().getHost();
  if (!host) return null;
  const { theme, themeTokens, appearance } = host;
  return {
    theme,
    themeTokens,
    ...(appearance && {
      applied: appearance.applied,
      systemMode: appearance.systemMode,
    }),
  };
}

export const appearance = Object.freeze({
  get: readAppearance,
  subscribe(listener) {
    const update = () => {
      const snapshot = readAppearance();
      if (snapshot) listener(snapshot);
    };
    const events = [productId(":ready"), productId(":theme")];
    update();
    for (const event of events) window.addEventListener(event, update);
    return () => {
      for (const event of events) window.removeEventListener(event, update);
    };
  },
});

export async function writeClipboardText(text) {
  if (typeof text !== "string") throw new Error("复制内容必须是文本");
  const host = globalThis[PRODUCT_KEYS.applicationGlobal];
  if (host?.writeClipboardText) return host.writeClipboardText(text);
  if (!globalThis.navigator?.clipboard) throw new Error("当前环境不支持剪贴板");
  return globalThis.navigator.clipboard.writeText(text);
}
