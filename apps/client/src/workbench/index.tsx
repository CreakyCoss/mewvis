import { createChatExecutionSource } from "@/chat/desktop/extensions";
import { chatService } from "@/workbench/shell/chat-service";
import { SystemFeedback } from "@/workbench/shell/feedback";
import { AppChatIntegration } from "@/workbench/shell/chat-integration";
import { HashRouter } from "react-router";
import { StartupGate } from "@/workbench/shell/startup";
import { AppRoutes } from "@/workbench/routes";
import { DialogSlot } from "@mewvis/plugin-host/ui/slots/dialog";
import { PluginUIProvider } from "@mewvis/plugin-host/ui/react";
import { nativeSidebars } from "./native-sidebars";
import { extensionUICatalog } from "./plugin-catalog";
import { extensionViewTransport } from "@/api/extensions";

const executionSource = createChatExecutionSource(chatService);

export const Workbench = () => (
  <SystemFeedback>
    <StartupGate>
      <PluginUIProvider
        nativeSidebars={nativeSidebars}
        source={extensionUICatalog}
        transport={extensionViewTransport}
        execution={executionSource}
      >
        <DialogSlot />
        <AppChatIntegration>
          <HashRouter>
            <AppRoutes />
          </HashRouter>
        </AppChatIntegration>
      </PluginUIProvider>
    </StartupGate>
  </SystemFeedback>
);

export default Workbench;
