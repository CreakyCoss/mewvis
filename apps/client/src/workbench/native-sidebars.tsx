import { useMemo } from "react";
import type { WorkspaceClient } from "@mewvis/plugin-sdk/workspace";
import type { NativeSidebarBinding } from "@mewvis/plugin-host/ui/react";
import nativePlugins from "virtual:mewvis-native-plugins";
import { invoke } from "@/transport";
import { subscribeWorkspaceFileChanges } from "./pages/chats/workspace-files";

const bindWorkspace = (pluginId: string, workspacePath: string): WorkspaceClient => ({
  invoke: (action, args) =>
    invoke("invoke_workspace_plugin_action", {
      input: { pluginId, workspacePath, action, args },
    }),
  subscribe: (refresh) =>
    subscribeWorkspaceFileChanges((path) => {
      if (path === workspacePath) refresh();
    }),
});

export const nativeSidebars: readonly NativeSidebarBinding[] = nativePlugins.flatMap(({ packageId, ui }) => {
  const decorate = ui.fileDecorations;
  const fileDecorations = decorate ? (root: string) => decorate(bindWorkspace(packageId, root)) : undefined;
  return Object.entries(ui.sidebars).map<NativeSidebarBinding>(([localId, { order, View }]) => ({
    packageId,
    localId,
    key: `native:${packageId}/${localId}`,
    order: order ?? 0,
    fileDecorations,
    View: ({ workspacePath, chatId }) => {
      const workspace = useMemo(() => bindWorkspace(packageId, workspacePath), [workspacePath]);
      return <View workspace={workspace} chatId={chatId} />;
    },
  }));
});
