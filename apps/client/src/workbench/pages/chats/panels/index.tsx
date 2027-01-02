import { ErrorBoundary } from "design-system/components/error-boundary";
import { FolderIcon } from "lucide-react";
import { uiSlotDefinitions } from "@mewvis/plugin-host/ui";
import { SidebarSlot, type SidebarSlotItem } from "@mewvis/plugin-host/ui/slots/sidebar";
import { UIIcon } from "@mewvis/plugin-host/ui/slots/icons";
import { ChatPanels, ChatPanel } from "./layout";
import { WorkspaceFiles } from "./files";

const PanelView = ({ renderView }: Pick<SidebarSlotItem, "renderView">) => renderView();

type ChatPanelTarget = { workspacePath: string; chatId: string };
export function WorkspaceChatPanels(target: ChatPanelTarget) {
  return (
    <ChatPanels defaultValue="files">
      <ChatPanel icon={<FolderIcon className="size-4" />} value="files" title="文件">
        <WorkspaceFiles workspacePath={target.workspacePath} />
      </ChatPanel>

      <SidebarSlot
        definition={uiSlotDefinitions.sessionSidebar}
        context={target}
        renderError={(error) => (
          <span title={error} aria-label="插件面板加载失败" className="text-destructive">
            !
          </span>
        )}
        render={({ key, title, icon, renderView }) => (
          <ChatPanel value={key} title={title} icon={<UIIcon name={icon} className="size-4" />}>
            <ErrorBoundary resetKey={JSON.stringify([target.workspacePath, target.chatId])}>
              <PanelView renderView={renderView} />
            </ErrorBoundary>
          </ChatPanel>
        )}
      />
    </ChatPanels>
  );
}
