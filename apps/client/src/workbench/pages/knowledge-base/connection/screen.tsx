import type { ReactNode } from "react";
import {
  ArrowRight,
  BookOpen,
  Cloud,
  LibraryBig,
  LoaderCircle,
  Monitor,
  Play,
  RotateCw,
  Settings2,
} from "lucide-react";
import { Button } from "design-system/components/ui/button";
import type { KnowledgeServiceConnection } from "@/knowledge";
import { KnowledgeWelcome, KnowledgeSample } from "@mewvis/knowledge-app";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "design-system/components/ui/dialog";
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
  const loading =
    !initial &&
    (settings.busy || (phase === "loading" ? "正在读取服务设置…" : phase === "connecting" ? "正在连接知识库…" : ""));
  const stopped = settings.managed && !service?.running;
  const problem = settings.open ? error : settings.failure || error;

  if (initial)
    return (
      <KnowledgeWelcome stage="service" title="开始使用知识库" subtitle="整理文档，搜索内容，随时查阅原文。">
        <div className="w-full rounded-2xl border bg-card px-4 text-card-foreground shadow-[0_16px_50px_-19px_#35347224] sm:px-6">
          <div className="flex flex-wrap items-center gap-4 py-6 sm:py-7">
            <span className="grid size-11 place-items-center rounded-xl bg-primary-subtle text-primary">
              <Monitor size={22} />
            </span>
            <div className="min-w-36 flex-1">
              <h2 className="font-semibold">在本机使用</h2>
              <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
                由 {APP_DISPLAY_NAME} 启动服务，退出应用时自动关闭。
              </p>
            </div>
            <Button
              className="h-10 min-w-28 max-[480px]:w-full"
              disabled={!!settings.busy}
              onClick={() =>
                settings.save({ mode: "managed", port: service.defaultManagedPort, autoStart: false }, true)
              }
            >
              {settings.busy || "启动服务"}
              <ArrowRight />
            </Button>
          </div>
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
              disabled={!!settings.busy}
              onClick={() => settings.configure("external")}
            >
              输入地址
            </Button>
          </div>
        </div>
        {problem && !settings.open && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {problem}
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-muted-foreground">
          <Button variant="ghost" size="sm" disabled={!!settings.busy} onClick={() => settings.configure("managed")}>
            <Settings2 />
            启动选项
          </Button>
          <span className="h-3 border-l" />
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="ghost" size="sm">
                <BookOpen />
                体验示例知识库
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
              <DialogHeader>
                <DialogTitle>示例知识库</DialogTitle>
                <DialogDescription>搜索示例文档，选择结果查看原文。体验期间不会启动服务或保存资料。</DialogDescription>
              </DialogHeader>
              <KnowledgeSample />
            </DialogContent>
          </Dialog>
        </div>
      </KnowledgeWelcome>
    );

  return (
    <div className="flex min-h-0 flex-1 overflow-y-auto px-4 py-8 text-sm">
      <div className="m-auto w-full max-w-lg">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <span className="mb-2 flex size-14 items-center justify-center rounded-2xl bg-primary-subtle text-primary">
            <LibraryBig className="size-7" strokeWidth={1.7} />
          </span>
          {loading ? (
            <p role="status" className="flex items-center gap-2 text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />
              {loading}
            </p>
          ) : (
            <>
              <h1 className="text-[22px] font-semibold">{stopped ? "本地服务已停止" : "知识库连接异常"}</h1>
              <p className="text-balance break-all text-muted-foreground select-text">{settings.address}</p>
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
          </div>
        )}
      </div>
    </div>
  );
}
