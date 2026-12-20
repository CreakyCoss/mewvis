import { ExternalLink, RotateCw, Square, X } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "design-system/components/ui/dialog";
import type { KnowledgeServiceStatus } from "@/knowledge";
import { ConnectionForm } from "./form";
import type { ConnectionSettings } from "./use-connection-settings";

interface ConnectionSettingsDialogProps {
  service: KnowledgeServiceStatus;
  settings: ConnectionSettings;
}

export function ConnectionSettingsDialog({ service, settings }: ConnectionSettingsDialogProps) {
  return (
    <DialogContent showCloseButton={false} className="max-h-[90dvh] gap-5 overflow-y-auto p-6 sm:max-w-[510px]">
      <DialogHeader className="gap-2 border-b p-0 pb-5">
        <div className="flex items-center justify-between">
          <DialogTitle className="text-lg font-semibold">
            {settings.preset === "managed" ? "启动选项" : settings.preset === "external" ? "连接已有服务" : "服务设置"}
          </DialogTitle>
          <DialogClose asChild>
            <Button size="icon" variant="ghost" aria-label="关闭服务设置" disabled={!!settings.busy}>
              <X />
            </Button>
          </DialogClose>
        </div>
        <DialogDescription className="break-all text-xs select-text">
          {settings.preset === "managed"
            ? "设置本机端口和启动方式。"
            : settings.preset === "external"
              ? "使用已部署的知识库服务地址。"
              : (settings.managed ? "本地托管" : "已有服务") + " · " + settings.address}
        </DialogDescription>
      </DialogHeader>
      <ConnectionForm
        preset={settings.preset}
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
    </DialogContent>
  );
}
