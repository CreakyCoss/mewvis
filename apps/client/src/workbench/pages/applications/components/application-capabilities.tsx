import { useEffect, useState } from "react";
import { ChevronRight, Share2 } from "lucide-react";
import type { Plugin } from "@/api/plugins";
import { getApplicationRuntime, type ApplicationUiTool } from "@/api/applications";

const audienceLabels = { "host-chat": "工作区对话", application: "其他应用" };
const riskLabels = { low: "低风险", medium: "中风险", high: "高风险" };

export const ApplicationCapabilities = ({ app }: { app: Plugin }) => {
  const items = app.services;
  const [tools, setTools] = useState<ApplicationUiTool[]>([]);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    const failed = () => {
      if (active) setError(true);
    };
    getApplicationRuntime(app.id).then((runtime) => {
      if (!active) return;
      setTools(runtime.tools);
      if (runtime.error || runtime.uiError) failed();
    }, failed);
    return () => {
      active = false;
    };
  }, [app.id]);

  const entries = app.references?.map((entry) => `/${entry.label}`).join("、");
  const forApps = items.some((item) => item.audience.includes("application"));

  return (
    <>
      {!!items.length && (
        <section className="border-t border-border/70 pt-4" aria-label="对外能力">
          <h4 className="flex items-center gap-2 text-xs font-medium">
            <Share2 className="size-3.5 text-muted-foreground" aria-hidden="true" />
            对外能力
          </h4>
          <ul className="mt-2 divide-y divide-border/50">
            {items.map((item) => (
              <li key={item.name} className="space-y-1 py-2.5 last:pb-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-auto break-words text-[13px] font-medium">{item.label}</span>
                  {item.audience.map((target) => (
                    <span key={target} className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                      {audienceLabels[target]}
                    </span>
                  ))}
                </div>
                <p className="text-xs leading-5 text-muted-foreground">{item.description}</p>
              </li>
            ))}
          </ul>
          {(entries || forApps) && (
            <p className="mt-3 rounded-lg bg-muted/45 px-3 py-2 text-xs leading-5 text-muted-foreground">
              {entries && `在工作区对话中输入 ${entries}，选择入口后即可使用对应能力。`}
              {forApps && "其他应用需在插件配置中声明所需方法。"}
            </p>
          )}
        </section>
      )}
      {!!tools.length && (
        <details className="group border-t border-border/70 pt-4">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-medium">
            <ChevronRight
              className="size-3.5 text-muted-foreground transition-transform group-open:rotate-90"
              aria-hidden="true"
            />
            应用内部工具
            <span className="text-muted-foreground">{tools.length}</span>
          </summary>
          <ul className="mt-2 divide-y divide-border/50">
            {tools.map((tool) => (
              <li key={tool.name} className="space-y-1 py-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <code className="break-all">{tool.name}</code>
                  <span className="shrink-0 text-muted-foreground">{tool.risk && riskLabels[tool.risk]}</span>
                </div>
                <p className="leading-5 text-muted-foreground">{tool.description}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          部分能力信息加载失败，请重新打开详情。
        </p>
      )}
    </>
  );
};
