import { KnowledgeApp } from "@mewvis/knowledge-app";
import { Sheet, SheetTrigger } from "design-system/components/ui/sheet";
import { Button } from "design-system/components/ui/button";
import { SlidersHorizontal } from "lucide-react";
import { useKnowledgeConnection } from "@/knowledge";
import { KnowledgeBaseHeader } from "./header";
import { ConnectionScreen } from "./connection/screen";
import { ConnectionSettingsSheet } from "./connection/settings-sheet";
import { useConnectionSettings } from "./connection/use-connection-settings";

export function KnowledgeBasePage() {
  const connection = useKnowledgeConnection();
  const { client, service } = connection;
  const settings = useConnectionSettings(connection);

  const settingsButton = (
    <SheetTrigger asChild>
      <Button variant={client ? "ghost" : "outline"} size={client ? "sm" : "default"} disabled={!!settings.busy}>
        <SlidersHorizontal />
        <span className={client ? "max-[365px]:sr-only" : undefined}>服务设置</span>
      </Button>
    </SheetTrigger>
  );

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
      <Sheet open={settings.open} onOpenChange={settings.onOpenChange}>
        {client ? (
          <KnowledgeBaseHeader managed={settings.managed} address={settings.address}>
            {settingsButton}
          </KnowledgeBaseHeader>
        ) : (
          <ConnectionScreen connection={connection} settings={settings}>
            {settingsButton}
          </ConnectionScreen>
        )}
        {service && service.settings.mode !== "disabled" && (
          <ConnectionSettingsSheet service={service} settings={settings} />
        )}
      </Sheet>
      {client && <KnowledgeApp knowledge={client} />}
    </section>
  );
}
