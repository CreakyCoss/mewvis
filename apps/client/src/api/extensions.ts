import type { ExtensionUICatalogSource } from "@mewvis/extension-host/ui/react";
import type {
  ExtensionUIContribution,
  ExtensionViewInput,
  ExtensionViewLease,
  ExtensionViewTransport,
} from "@mewvis/extension-host/ui/transport";
import { invokeNode } from "@/transport/http";
import { getConnectionState, listenNode, observeConnection } from "@/transport/events";

export type ExtensionSchema = Record<string, unknown> & {
  properties?: Record<string, ExtensionSchema>;
  required?: string[];
  type?: string;
  title?: string;
  description?: string;
  enum?: unknown[];
  default?: unknown;
};
export type DesktopExtension = {
  id: string;
  displayName: string;
  source: "bundled" | "local";
  path: string;
  enabled: boolean;
  version: string | null;
  description: string;
  modules: string[];
  capabilities: string[];
  config: Record<string, unknown>;
  configSchema: ExtensionSchema | null;
  error: string | null;
};

export const listExtensions = () => invokeNode<DesktopExtension[]>("list_extensions", { input: {} });
const mutate = (command: string, input: Record<string, unknown>) => invokeNode<DesktopExtension[]>(command, { input });
export const addExtension = (path: string) => mutate("add_extension", { path });
export const configureExtension = (id: string, patch: { enabled?: boolean; config?: Record<string, unknown> }) =>
  mutate("configure_extension", { id, ...patch });
export const removeExtension = (id: string) => mutate("remove_extension", { id });

export const listExtensionUIContributions = () =>
  invokeNode<ExtensionUIContribution[]>("list_extension_ui_contributions", { input: {} });
export const openExtensionView = (input: ExtensionViewInput) =>
  invokeNode<ExtensionViewLease>("open_extension_view", { input });
export const queryExtensionView = (token: string, method: string, input: unknown, requestId: number) =>
  invokeNode<unknown>("query_extension_view", { input: { token, method, arguments: input, requestId } });
export const cancelExtensionViewRequest = (token: string, requestId: number) =>
  invokeNode<void>("cancel_extension_view_request", { input: { token, requestId } });
export const closeExtensionView = (token: string) => invokeNode<void>("close_extension_view", { input: { token } });

/** Bind application HTTP/events to the native UI host's ports. */
export const extensionUICatalog: ExtensionUICatalogSource = {
  list: listExtensionUIContributions,
  async subscribe(changed) {
    const stop = await listenNode("extensions_changed", changed);
    // The provider refreshes after subscribing. Re-read on reconnect, never
    // on stream teardown (WebKit closes the stream before pagehide on reload).
    const disconnect = observeConnection(() => {
      const state = getConnectionState();
      if (state === "connected" || state === "reload-required") changed();
    });
    return () => {
      disconnect();
      stop();
    };
  },
};
export const extensionViewTransport: ExtensionViewTransport = {
  open: openExtensionView,
  close: closeExtensionView,
  query: queryExtensionView,
  cancel: cancelExtensionViewRequest,
};
