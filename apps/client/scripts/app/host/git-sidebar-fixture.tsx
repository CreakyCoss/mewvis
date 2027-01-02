import { createRoot } from "react-dom/client";
import { useState } from "react";
import { PluginUIProvider } from "@mewvis/plugin-host/ui/react";
import { nativeSidebars } from "@/workbench/native-sidebars";
import { extensionUICatalog, usePluginCatalogStore } from "@/workbench/plugin-catalog";
import { extensionViewTransport } from "@/api/extensions";
import { WorkspaceChatPanels } from "@/workbench/pages/chats/panels";
import { WorkspaceFileWatcher } from "@/workbench/pages/chats/workspace-files";

const bindings = nativeSidebars.map(({ View, ...binding }) => ({
  ...binding,
  View: (props: React.ComponentProps<typeof View>) => {
    if (document.body.dataset.fail) throw new Error("test panel failure");
    return <View {...props} />;
  },
}));

const Workspace = () => {
  const [workspacePath, setPath] = useState(new URL(location.href).searchParams.get("workspace")!);
  Object.assign(window, { setPath, configure: usePluginCatalogStore.getState().configure });
  return (
    <PluginUIProvider nativeSidebars={bindings} source={extensionUICatalog} transport={extensionViewTransport}>
      <input aria-label="聊天输入" />
      <WorkspaceFileWatcher workspacePath={workspacePath} />
      <WorkspaceChatPanels workspacePath={workspacePath} chatId="test" />
    </PluginUIProvider>
  );
};
createRoot(document.getElementById("root")!).render(<Workspace />);
