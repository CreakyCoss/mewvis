import { useEffect, useState } from "react";
import type { KnowledgeWorkspace } from "@mewvis/knowledge-sdk";
import { Database, ExternalLink, RefreshCw, SlidersHorizontal } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { Dialog, DialogContent, DialogTrigger, DialogTitle } from "design-system/components/ui/dialog";
import { knowledgeError, reportKnowledgeFailure } from "@/knowledge-client";
import { platform } from "@/platform";

type Catalog = Awaited<ReturnType<KnowledgeWorkspace["bases"]["list"]>>;

export function KnowledgeCatalog({ client, endpoint }: { client: KnowledgeWorkspace; endpoint: string }) {
  const [result, setResult] = useState<Catalog>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const reload = () => setRefresh((count) => count + 1);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void client.bases
      .list()
      .then(
        (next) => {
          if (active) setResult(next);
        },
        (e) => {
          if (active) reportKnowledgeFailure(client, e);
        },
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [client, refresh]);

  return (
    <section aria-label="知识库列表" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-medium">知识库列表</h3>
        {result && <span className="text-sm tabular-nums text-muted-foreground">{result.items.length}</span>}
        <Button
          size="icon-sm"
          variant="ghost"
          title="刷新知识库"
          aria-label="刷新知识库"
          disabled={loading}
          onClick={reload}
        >
          <RefreshCw className={loading ? "animate-spin" : ""} />
        </Button>
        <div className="ml-auto flex flex-wrap gap-2">
          {client.web !== "none" && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void platform.openExternal(endpoint).catch((e) => setError(knowledgeError(e)))}
            >
              在浏览器打开 <ExternalLink />
            </Button>
          )}
          {client.web === "embeddable" && (
            <Dialog
              onOpenChange={(open) => {
                if (!open) reload();
              }}
            >
              <DialogTrigger asChild>
                <Button size="sm">
                  <SlidersHorizontal />
                  管理知识库
                </Button>
              </DialogTrigger>
              <DialogContent
                aria-describedby={undefined}
                className="!flex h-[94dvh] w-[96vw] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
              >
                <DialogTitle className="border-b px-5 py-3 text-base">管理知识库</DialogTitle>
                <iframe
                  title="知识库管理页面"
                  className="min-h-0 w-full flex-1 border-0"
                  src={endpoint}
                  referrerPolicy="no-referrer"
                />
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {loading && !result && (
        <p role="status" className="text-sm text-muted-foreground">
          正在读取知识库…
        </p>
      )}
      {result && (
        <>
          {!!result.unavailable.length && (
            <p role="status" className="text-sm text-muted-foreground">
              {result.unavailable.length} 个供应商连接暂时不可用，请检查服务配置。
            </p>
          )}
          {result.items.length ? (
            <ul className="divide-y divide-border/70 rounded-xl border bg-card">
              {result.items.map((base) => (
                <li key={JSON.stringify([base.connectionId, base.id])} className="flex items-center gap-3 px-5 py-4">
                  <Database className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{base.name}</p>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {base.connectionName} · {base.provider}
                    </p>
                  </div>
                  {base.documentCount !== undefined && (
                    <span className="text-xs tabular-nums text-muted-foreground">{base.documentCount} 篇文档</span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            !result.unavailable.length && (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-10 text-center text-muted-foreground">
                <Database className="mb-1 size-6" />
                <p className="font-medium text-foreground">还没有知识库</p>
                {client.canManage && client.web !== "none" && (
                  <p className="text-xs">打开管理页面，配置供应商并创建知识库。</p>
                )}
              </div>
            )
          )}
        </>
      )}
    </section>
  );
}
