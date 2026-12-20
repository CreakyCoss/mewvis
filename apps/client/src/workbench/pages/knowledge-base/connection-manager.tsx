import { useState } from "react";
import {
  DatabaseZap,
  ExternalLink,
  Link2,
  LoaderCircle,
  Monitor,
  Play,
  RotateCw,
  SlidersHorizontal,
  Square,
  X,
} from "lucide-react";
import { Button } from "design-system/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "design-system/components/ui/sheet";
import { platform } from "@/platform";
import { knowledgeError, type KnowledgeServiceConnection } from "@/knowledge";
import { ConnectionForm } from "./connection-form";

export function ConnectionManager({ connection }: { connection: KnowledgeServiceConnection }) {
  const { client, service, phase, error } = connection;
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState("");
  const [failure, setFailure] = useState("");

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    setFailure("");
    try {
      await action();
      setEditing(false);
    } catch (e) {
      setFailure(knowledgeError(e));
    } finally {
      setBusy("");
    }
  }

  const settings = service?.settings;
  const initial = settings?.mode === "disabled";
  const managed = settings?.mode === "managed";
  const endpoint = settings?.mode === "external" ? settings.endpoint : service?.url;
  const address = endpoint ?? (managed ? (settings.port ? "本机端口 " + settings.port : "自动分配端口") : "");
  const mode = managed ? "本地托管" : "已有服务";
  const Icon = managed ? Monitor : Link2;
  const retry = () => void run("正在连接…", connection.refresh);
  const control = (action: "start" | "stop" | "restart") =>
    void run({ start: "正在启动…", stop: "正在停止…", restart: "正在重启…" }[action], () => connection.control(action));

  const form = service && (
    <ConnectionForm
      key={service.settings.mode}
      service={service}
      busy={busy}
      onEdit={() => setFailure("")}
      onSave={(input, start) =>
        void run(start ? "正在启动…" : "正在保存…", async () => {
          await connection.save(input);
          if (start) await connection.control("start");
        })
      }
    >
      {client && client.web !== "none" && endpoint && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => void platform.openExternal(endpoint).catch((e) => setFailure(knowledgeError(e)))}
        >
          <ExternalLink /> 在浏览器打开
        </Button>
      )}
      {managed && service.running && (
        <>
          <Button type="button" size="sm" variant="outline" onClick={() => control("restart")}>
            <RotateCw /> 重启
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => control("stop")}>
            <Square /> 停止
          </Button>
        </>
      )}
    </ConnectionForm>
  );

  const settingsButton = (
    <SheetTrigger asChild>
      <Button variant={client ? "ghost" : "outline"} size={client ? "sm" : "default"} disabled={!!busy}>
        <SlidersHorizontal />
        <span className={client ? "max-[365px]:sr-only" : undefined}>服务设置</span>
      </Button>
    </SheetTrigger>
  );
  // Keep the first-use form mounted until its draft has been accepted.
  const loading =
    !initial && (busy || (phase === "loading" ? "正在读取服务设置…" : phase === "connecting" ? "正在连接知识库…" : ""));
  const stopped = managed && !service?.running;
  const problem = editing ? error : failure || error;

  return (
    <Sheet
      open={editing}
      onOpenChange={(open) => {
        if (busy) return;
        setFailure("");
        setEditing(open);
      }}
    >
      {client ? (
        <header
          aria-label="知识库服务"
          className="flex h-12 shrink-0 items-center gap-2 border-b px-3 text-[13px] sm:gap-3 sm:px-5"
        >
          <span className="flex shrink-0 items-center gap-2 font-medium">
            <Icon className="size-4" />
            {mode}
          </span>
          <span
            role="status"
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-success-subtle px-2.5 py-1 text-xs font-medium text-success"
          >
            <span className="size-1.5 rounded-full bg-current" />
            已连接
          </span>
          <span
            title={endpoint}
            className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground select-text max-[540px]:invisible"
          >
            {endpoint}
          </span>
          {settingsButton}
        </header>
      ) : (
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
                    {initial ? "选择服务的运行方式，连接后直接进入工作台。" : address}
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
                  form
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {service && settingsButton}
                    {stopped ? (
                      <Button onClick={() => control("start")}>
                        <Play />
                        启动服务
                      </Button>
                    ) : (
                      <Button onClick={retry}>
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
      )}
      {service && !initial && (
        <SheetContent
          showCloseButton={false}
          className="gap-6 overflow-y-auto p-6 data-[side=right]:w-full data-[side=right]:sm:max-w-[480px]"
        >
          <SheetHeader className="gap-2 border-b p-0 pb-5">
            <div className="flex items-center justify-between">
              <SheetTitle className="text-lg font-semibold">服务设置</SheetTitle>
              <SheetClose asChild>
                <Button size="icon" variant="ghost" aria-label="关闭服务设置" disabled={!!busy}>
                  <X />
                </Button>
              </SheetClose>
            </div>
            <SheetDescription className="break-all text-xs select-text">
              {mode} · {address}
            </SheetDescription>
          </SheetHeader>
          {form}
          {failure && (
            <p role="alert" className="text-destructive">
              {failure}
            </p>
          )}
        </SheetContent>
      )}
    </Sheet>
  );
}
