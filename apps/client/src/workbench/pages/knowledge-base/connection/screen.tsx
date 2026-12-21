import type { ReactNode } from "react";
import { ArrowRight, Cloud, LoaderCircle, Monitor, RotateCw, Settings2 } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import type { KnowledgeServiceConnection } from "@/knowledge";
import { KnowledgeWelcome } from "@mewvis/knowledge-app";
import { KnowledgeSampleDialog } from "../sample-dialog";
import { APP_DISPLAY_NAME } from "@/product-config";
import type { ConnectionSettings } from "./use-connection-settings";

interface ConnectionScreenProps {
  connection: KnowledgeServiceConnection;
  settings: ConnectionSettings;
  children?: ReactNode;
}

export function ConnectionScreen({ connection, settings, children }: ConnectionScreenProps) {
  const { service, phase, error } = connection;
  const initial = service?.settings.mode === "disabled";
  const stopped = service?.settings.mode === "managed" && !service.running;
  const problem = settings.open ? error : settings.failure || error;
  const loading = phase === "loading" ? "正在读取服务设置…" : phase === "connecting" ? "正在连接知识库…" : "";
  const busy = settings.busy;

  if (loading) {
    return (
      <KnowledgeWelcome stage="service" title="知识库" subtitle={<span role="status">{loading}</span>}>
        <LoaderCircle className="size-5 animate-spin text-primary motion-reduce:animate-none" />
      </KnowledgeWelcome>
    );
  }

  const local = initial || stopped;
  const title = initial ? "开始使用知识库" : stopped ? "本地服务已停止" : "知识库连接异常";
  const subtitle = initial
    ? "整理文档，搜索内容，随时查阅原文。"
    : stopped
      ? "启动服务后即可继续检索和查阅已保存的资料。"
      : "请检查服务设置，或尝试重新连接。";
  const Icon = local || settings.managed ? Monitor : Cloud;

  function connect() {
    if (initial && service) {
      void settings.save({ mode: "managed", port: service.defaultManagedPort, autoStart: false }, true);
    } else if (stopped) {
      settings.control("start");
    } else {
      settings.retry();
    }
  }

  return (
    <KnowledgeWelcome stage="service" title={title} subtitle={subtitle}>
      <div className="w-full rounded-2xl border bg-card px-4 text-card-foreground shadow-[0_16px_50px_-19px_#35347224] sm:px-6">
        <div className="flex flex-wrap items-center gap-4 py-[clamp(1rem,calc(10cqh-2rem),1.75rem)]">
          <span className="grid size-11 place-items-center rounded-xl bg-primary-subtle text-primary">
            <Icon size={22} />
          </span>
          <div className="min-w-36 flex-1">
            <h2 className="font-semibold">
              {initial ? "在本机使用" : settings.managed ? "本地托管" : service ? "已有服务" : "知识库服务"}
            </h2>
            <p className="mt-1 text-[13px] leading-5 text-muted-foreground select-text [overflow-wrap:anywhere]">
              {initial ? <>由 {APP_DISPLAY_NAME} 启动服务，退出应用时自动关闭。</> : settings.address}
            </p>
          </div>
          <Button className="h-10 min-w-28 max-[480px]:w-full" disabled={!!busy} onClick={connect}>
            {busy ? (
              <>
                <LoaderCircle className="animate-spin motion-reduce:animate-none" />
                <span role="status">{busy}</span>
              </>
            ) : local ? (
              <>
                启动服务
                <ArrowRight />
              </>
            ) : (
              <>
                <RotateCw />
                重试
              </>
            )}
          </Button>
        </div>
        {local && (
          <div className="flex flex-wrap items-center gap-4 border-t py-6 sm:py-7">
            <span className="grid size-11 place-items-center rounded-xl bg-muted text-muted-foreground">
              <Cloud size={22} />
            </span>
            <div className="min-w-36 flex-1">
              <h2 className="font-semibold">连接已有服务</h2>
              <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
                使用已部署的 {APP_DISPLAY_NAME} 知识库服务地址。
              </p>
            </div>
            <Button
              className="h-10 min-w-28 max-[480px]:w-full"
              variant="outline"
              disabled={!!busy}
              onClick={() => settings.configure("external")}
            >
              输入地址
            </Button>
          </div>
        )}
        {problem && !settings.open && !busy && (
          <p role="alert" className="border-t py-4 text-sm text-destructive [overflow-wrap:anywhere]">
            {problem}
          </p>
        )}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-muted-foreground">
        {initial ? (
          <Button variant="ghost" size="sm" disabled={!!busy} onClick={() => settings.configure("managed")}>
            <Settings2 />
            启动选项
          </Button>
        ) : (
          service && children
        )}
        {service && <span className="h-3 border-l" />}
        <KnowledgeSampleDialog />
      </div>
    </KnowledgeWelcome>
  );
}
