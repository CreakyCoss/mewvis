import { KnowledgeApp } from "@mewvis/knowledge-app";
import { Dialog, DialogTrigger } from "design-system/components/ui/dialog";
import { Button } from "design-system/components/ui/button";
import { SlidersHorizontal } from "lucide-react";
import { useKnowledgeConnection } from "@/knowledge";
import { KnowledgeBaseStatus } from "./status";
import { ConnectionScreen } from "./connection/screen";
import { ConnectionSettingsDialog } from "./connection/settings-dialog";
import { useConnectionSettings } from "./connection/use-connection-settings";

export function KnowledgeBasePage() {
  const connection = useKnowledgeConnection();
  const { client, service } = connection;
  const settings = useConnectionSettings(connection);
  const settingsButton = (
    <DialogTrigger asChild>
      <Button
        variant={client ? "ghost" : "outline"}
        size={client ? "sm" : "default"}
        disabled={!!settings.busy}
        className={client ? "text-xs" : undefined}
      >
        <SlidersHorizontal />
        服务设置
      </Button>
    </DialogTrigger>
  );

  return (
    <section
      className="knowledge-service flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background"
      style={{ containerType: "size" }}
    >
      <Dialog open={settings.open} onOpenChange={settings.onOpenChange}>
        {client ? (
          <>
            <KnowledgeApp knowledge={client} />
            {!settings.open && settings.failure && (
              <p role="alert" className="text-sm text-destructive">
                {settings.failure}
              </p>
            )}
            <KnowledgeBaseStatus
              managed={settings.managed}
              address={settings.address}
              openExternal={settings.openExternal}
            >
              {settingsButton}
            </KnowledgeBaseStatus>
          </>
        ) : (
          <ConnectionScreen connection={connection} settings={settings}>
            {settingsButton}
          </ConnectionScreen>
        )}
        {service && <ConnectionSettingsDialog service={service} settings={settings} />}
      </Dialog>
    </section>
  );
}
