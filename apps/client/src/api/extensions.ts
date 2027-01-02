import type {
  ExtensionUIContribution,
  ExtensionViewInput,
  ExtensionViewLease,
  ExtensionViewTransport,
} from "@mewvis/plugin-host/ui/transport";
import { invokeNode } from "@/transport/http";

export const listExtensionUIContributions = () =>
  invokeNode<ExtensionUIContribution[]>("list_extension_ui_contributions", { input: {} });
export const openExtensionView = (input: ExtensionViewInput) =>
  invokeNode<ExtensionViewLease>("open_extension_view", { input });
export const queryExtensionView = (token: string, method: string, input: unknown, requestId: number) =>
  invokeNode<unknown>("query_extension_view", { input: { token, method, arguments: input, requestId } });
export const cancelExtensionViewRequest = (token: string, requestId: number) =>
  invokeNode<void>("cancel_extension_view_request", { input: { token, requestId } });
export const closeExtensionView = (token: string) => invokeNode<void>("close_extension_view", { input: { token } });

export const extensionViewTransport: ExtensionViewTransport = {
  open: openExtensionView,
  close: closeExtensionView,
  query: queryExtensionView,
  cancel: cancelExtensionViewRequest,
};
