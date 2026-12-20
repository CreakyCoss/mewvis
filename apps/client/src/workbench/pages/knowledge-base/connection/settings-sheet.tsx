import { ExternalLink, RotateCw, Square, X } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "design-system/components/ui/sheet";
import type { KnowledgeServiceStatus } from "@/knowledge";
import { ConnectionForm } from "./form";
import type { ConnectionSettings } from "./use-connection-settings";

interface ConnectionSettingsSheetProps {
  service: KnowledgeServiceStatus;
  settings: ConnectionSettings;
}

export function ConnectionSettingsSheet({ service, settings }: ConnectionSettingsSheetProps) {
  return (
    <SheetContent
      showCloseButton={false}
      className="gap-6 overflow-y-auto p-6 data-[side=right]:w-full data-[side=right]:sm:max-w-[480px]"
    >
      <SheetHeader className="gap-2 border-b p-0 pb-5">
        <div className="flex items-center justify-between">
          <SheetTitle className="text-lg font-semibold">服务设置</SheetTitle>
          <SheetClose asChild>
            <Button size="icon" variant="ghost" aria-label="关闭服务设置" disabled={!!settings.busy}>
              <X />
            </Button>
          </SheetClose>
        </div>
        <SheetDescription className="break-all text-xs select-text">
          {settings.managed ? "本地托管" : "已有服务"} · {settings.address}
        </SheetDescription>
      </SheetHeader>
      <ConnectionForm
        key={service.settings.mode}
        service={service}
        busy={settings.busy}
        onEdit={settings.clearFailure}
        onSave={settings.save}
      >
        {settings.openExternal && (
          <Button type="button" size="sm" variant="ghost" onClick={settings.openExternal}>
            <ExternalLink /> 在浏览器打开
          </Button>
        )}
        {settings.managed && service.running && (
          <>
            <Button type="button" size="sm" variant="outline" onClick={() => settings.control("restart")}>
              <RotateCw /> 重启
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => settings.control("stop")}>
              <Square /> 停止
            </Button>
          </>
        )}
      </ConnectionForm>
      {settings.failure && (
        <p role="alert" className="text-destructive">
          {settings.failure}
        </p>
      )}
    </SheetContent>
  );
}
