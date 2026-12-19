import { useState } from "react";
import { DatabaseZap, Link2, Play, RotateCw, Server, Settings2, Square } from "lucide-react";
import { PageHeader } from "design-system/components/page-header";
import { Button } from "design-system/components/ui/button";
import { cn } from "design-system/lib/utils";
import {
  controlKnowledgeService,
  knowledgeError,
  refreshKnowledgeClient,
  useKnowledgeClient,
} from "@/knowledge-client";
import { ConnectionForm } from "./connection-form";
import { KnowledgeCatalog } from "./catalog";

export function KnowledgeServicePage() {
  const { phase, client, service, error } = useKnowledgeClient();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState("");
  const [failure, setFailure] = useState("");
  const settings = service?.settings;
  const managed = settings?.mode === "managed";
  const endpoint = settings?.mode === "external" ? settings.endpoint : service?.url;
  const status =
    busy ||
    {
      loading: "读取设置中",
      connecting: "连接中",
      connected: "已连接",
      error: "连接异常",
      disconnected: managed ? "未启动" : "未配置",
    }[phase];

  async function control(action: "start" | "stop" | "restart") {
    setFailure("");
    setBusy({ start: "启动中", stop: "停止中", restart: "重启中" }[action]);
    try {
      await controlKnowledgeService(action);
    } catch (e) {
      setFailure(knowledgeError(e));
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-surface/45">
      <PageHeader title="新知识库" icon={<DatabaseZap />} description="连接知识库服务，管理供应商和资料。" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl space-y-8 px-5 py-7 text-sm lg:px-8">
          <section className="space-y-4">
            <div className="flex items-center gap-3">
              <h3 className="text-base font-medium">服务连接</h3>
              <span
                role="status"
                className={cn(
                  "flex items-center gap-1.5 text-xs text-muted-foreground",
                  !busy && phase === "connected" && "text-success",
                  !busy && phase === "error" && "text-destructive",
                )}
              >
                <span className="size-1.5 rounded-full bg-current" />
                {status}
              </span>
              {service && settings?.mode !== "disabled" && !editing && (
                <Button
                  className="ml-auto"
                  size="sm"
                  variant="outline"
                  disabled={!!busy}
                  onClick={() => {
                    setFailure("");
                    setEditing(true);
                  }}
                >
                  <Settings2 />
                  连接设置
                </Button>
              )}
            </div>
            {service && (
              <div className="rounded-xl border bg-card p-5">
                {editing || settings?.mode === "disabled" ? (
                  <ConnectionForm
                    key={settings?.mode}
                    service={service}
                    onClose={(start) => {
                      setEditing(false);
                      if (start) void control("start");
                    }}
                  />
                ) : (
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                      {managed ? <Server className="size-5" /> : <Link2 className="size-5" />}
                    </div>
                    <div className="min-w-0 flex-1 basis-48">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{managed ? "本地托管" : "已有服务"}</span>
                        {managed && (
                          <span className="text-xs text-muted-foreground">
                            {settings.autoStart ? "随应用启动" : "手动启动"}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 select-text break-all text-muted-foreground">
                        {endpoint ?? (managed && (settings.port ? "本机端口 " + settings.port : "自动分配端口"))}
                      </p>
                    </div>
                    {managed &&
                      (service.running ? (
                        <>
                          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void control("restart")}>
                            <RotateCw />
                            重启
                          </Button>
                          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void control("stop")}>
                            <Square />
                            停止
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" disabled={!!busy} onClick={() => void control("start")}>
                          <Play />
                          启动
                        </Button>
                      ))}
                  </div>
                )}
              </div>
            )}
            {(error || failure) && (
              <div className="flex flex-wrap items-center gap-2">
                <p role="alert" className="text-destructive">
                  {failure || error}
                </p>
                {(!service || service.sessionId || failure) && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setFailure("");
                      void refreshKnowledgeClient();
                    }}
                  >
                    重试
                  </Button>
                )}
              </div>
            )}
          </section>
          {client && endpoint && <KnowledgeCatalog key={service?.sessionId} client={client} endpoint={endpoint} />}
        </div>
      </div>
    </section>
  );
}
