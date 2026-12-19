import { useEffect, useState } from "react";
import { Database, ExternalLink } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { Dialog, DialogContent, DialogTrigger, DialogTitle } from "design-system/components/ui/dialog";
import { Input } from "design-system/components/ui/input";
import { Switch } from "design-system/components/ui/switch";
import { platform } from "@/platform";
import { invoke } from "@/transport";

interface ServiceStatus {
  enabled: boolean;
  port: number;
  running: boolean;
  url?: string;
  error?: string;
}
interface Catalog {
  items: { id: string; name: string; connectionId: string; connectionName: string }[];
  unavailable: { connectionId: string; code: string }[];
}

export function KnowledgeServiceSettings() {
  const [status, setStatus] = useState<ServiceStatus>();
  const [enabled, setEnabled] = useState(false);
  const [port, setPort] = useState("0");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [catalog, setCatalog] = useState<Catalog>();
  function display(next: ServiceStatus) {
    setStatus(next);
    setEnabled(next.enabled);
    setPort(String(next.port));
    setCatalog(undefined);
  }
  useEffect(() => {
    let active = true;
    void invoke<ServiceStatus>("get_knowledge_service")
      .then((next) => {
        if (active) display(next);
      })
      .catch(() => {
        if (active) setError("无法读取知识库启动设置。");
      });
    return () => {
      active = false;
    };
  }, []);
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作失败，请重试。");
    } finally {
      setBusy(false);
    }
  }
  const changed = enabled !== status?.enabled || port !== String(status?.port);
  return (
    <form
      className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-4 border-b border-border/70 px-6 py-5 lg:px-8 max-sm:gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () =>
          display(await invoke<ServiceStatus>("save_knowledge_service", { input: { enabled, port: Number(port) } })),
        );
      }}
    >
      <Database aria-hidden="true" className="mt-0.5 size-6 text-primary" />
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-medium">知识库服务</h2>
          <label className="flex items-center gap-3 text-sm">
            随宿主启动
            <Switch checked={enabled} disabled={busy || !status} onCheckedChange={setEnabled} />
          </label>
        </div>
        <p className="text-sm leading-6 text-muted-foreground">
          保存后立即生效。退出宿主时只关闭由它启动的服务。端口填 0 可自动分配。
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            本机端口
            <Input
              className="w-28"
              type="number"
              min={0}
              max={65535}
              step={1}
              required
              disabled={busy || !status}
              value={port}
              onChange={(event) => setPort(event.target.value)}
            />
          </label>
          <Button size="sm" type="submit" disabled={!status || busy || (!changed && !status.error)}>
            {status?.error && !changed ? "重试" : "保存"}
          </Button>
          {status && (
            <span role="status" className="select-text break-all text-sm text-muted-foreground">
              {status.url ?? (status.enabled ? "未启动" : "已关闭")}
            </span>
          )}
        </div>
        {status?.url && (
          <div className="flex flex-wrap gap-2">
            <Dialog>
              <DialogTrigger asChild>
                <Button type="button" size="sm" variant="outline">
                  管理知识库
                </Button>
              </DialogTrigger>
              <DialogContent
                aria-describedby={undefined}
                className="!flex h-[94dvh] w-[96vw] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
              >
                <DialogTitle className="border-b px-5 py-3 text-base">知识库服务</DialogTitle>
                <iframe title="知识库管理页面" className="min-h-0 w-full flex-1 border-0" src={status.url} />
              </DialogContent>
            </Dialog>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => void run(() => platform.openExternal(status.url!))}
            >
              在浏览器打开
              <ExternalLink aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => void run(async () => setCatalog(await invoke<Catalog>("list_knowledge_service_bases")))}
            >
              {catalog ? "刷新知识库" : "查看知识库"}
            </Button>
          </div>
        )}
        {catalog && (
          <div className="space-y-1 text-sm">
            {!catalog.items.length && !catalog.unavailable.length && <p>还没有知识库，可在管理页面配置服务商。</p>}
            {catalog.items.map((base) => (
              <p className="break-words" key={JSON.stringify([base.connectionId, base.id])}>
                {base.connectionName} · {base.name}
              </p>
            ))}
            {!!catalog.unavailable.length && <p>{catalog.unavailable.length} 个连接暂时不可用，请在管理页面检查。</p>}
          </div>
        )}
        {(error || status?.error) && (
          <p role="alert" className="text-sm text-destructive">
            {error || status?.error}
          </p>
        )}
      </div>
    </form>
  );
}
