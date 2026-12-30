import type { ApplicationTool } from "@mewvis/app-sdk/tools";
import { Checkbox } from "design-system/components/ui/checkbox";

export const ToolPermissions = ({
  tools,
  onChange,
  disabled,
}: {
  tools: ApplicationTool[];
  onChange(tools: ApplicationTool[]): void;
  disabled: boolean;
}) => (
  <fieldset disabled={disabled} className="min-w-0 space-y-2">
    <legend className="flex w-full items-center justify-between gap-2 text-sm font-medium">
      工具授权
      <span className="text-xs font-normal text-muted-foreground">
        已选择 {tools.filter((tool) => tool.enabled).length} / {tools.length}
      </span>
    </legend>
    <p className="text-xs leading-5 text-muted-foreground">
      保存后从下一轮对话生效。文件、网络和命令仍受权限声明与沙箱限制。
    </p>
    <div className="flex items-center gap-3 text-xs text-primary">
      <button type="button" onClick={() => onChange(tools.map((tool) => ({ ...tool, enabled: true })))}>
        全选
      </button>
      <button type="button" onClick={() => onChange(tools.map((tool) => ({ ...tool, enabled: false })))}>
        清空
      </button>
    </div>
    <div className="max-h-56 overflow-y-auto rounded-lg border border-border/70">
      {tools.map((tool) => (
        <label
          key={tool.name}
          className="flex cursor-pointer items-start gap-3 border-b border-border/50 px-3 py-2 last:border-0 hover:bg-muted/60"
        >
          <Checkbox
            className="mt-1"
            checked={tool.enabled}
            disabled={disabled}
            onCheckedChange={(v) =>
              onChange(tools.map((entry) => (entry.name === tool.name ? { ...entry, enabled: v === true } : entry)))
            }
          />
          <span className="min-w-0 text-sm [overflow-wrap:anywhere]">
            {tool.label || tool.name}
            <span className="ml-2 text-xs text-muted-foreground">
              {tool.source === "host" ? "宿主工具" : "应用工具"}
              {tool.source === "application" && (
                <span className={tool.risk === "high" ? "text-destructive" : undefined}>
                  {" · "}
                  {tool.risk ? { low: "低风险", medium: "中风险", high: "高风险" }[tool.risk] : "未声明风险"}
                </span>
              )}
            </span>
            <span className="block text-xs text-muted-foreground">{tool.description}</span>
          </span>
        </label>
      ))}
    </div>
  </fieldset>
);
