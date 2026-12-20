import type { ReactNode } from "react";
import { DatabaseZap, LoaderCircle, Play, RotateCw } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import type { KnowledgeServiceConnection } from "@/knowledge";
import { ConnectionForm } from "./form";
import type { ConnectionSettings } from "./use-connection-settings";

interface ConnectionScreenProps {
  connection: KnowledgeServiceConnection;
  settings: ConnectionSettings;
  children?: ReactNode;
}

export function ConnectionScreen({ connection, settings, children }: ConnectionScreenProps) {
  const { service, phase, error } = connection;
  const initial = service?.settings.mode === "disabled";
  // Keep the first-use form mounted until its draft has been accepted.
  const loading =
    !initial &&
    (settings.busy || (phase === "loading" ? "正在读取服务设置…" : phase === "connecting" ? "正在连接知识库…" : ""));
  const stopped = settings.managed && !service?.running;
  const problem = settings.open ? error : settings.failure || error;

  return (
    <div className="flex min-h-0 flex-1 overflow-y-auto px-4 py-8 text-sm">
      <div className="m-auto w-full max-w-lg">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <span className="mb-2 flex size-14 items-center justify-center rounded-2xl bg-primary-subtle text-primary">
            <DatabaseZap className="size-7" strokeWidth={1.7} />
          </span>
          {loading ? (
            <p role="status" className="flex items-center gap-2 text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />
              {loading}
            </p>
          ) : (
            <>
              <h1 className="text-[22px] font-semibold">
                {initial ? "连接知识库" : stopped ? "本地服务已停止" : "知识库连接异常"}
              </h1>
              <p className="text-balance break-all text-muted-foreground select-text">
                {initial ? "选择服务的运行方式，连接后直接进入工作台。" : settings.address}
              </p>
            </>
          )}
        </div>
        {!loading && (
          <div className="space-y-4 rounded-2xl border bg-card p-5 text-card-foreground shadow-[var(--shadow-card)] sm:p-6">
            {problem && (
              <p role="alert" className="text-destructive">
                {problem}
              </p>
            )}
            {initial ? (
              <ConnectionForm
                service={service}
                busy={settings.busy}
                onEdit={settings.clearFailure}
                onSave={settings.save}
              />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                {service && children}
                {stopped ? (
                  <Button onClick={() => settings.control("start")}>
                    <Play />
                    启动服务
                  </Button>
                ) : (
                  <Button onClick={settings.retry}>
                    <RotateCw />
                    重试
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
