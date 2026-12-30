import { APP_DISPLAY_NAME, productId } from "@mewvis/product-config";
import {
  Blocks,
  BookOpen,
  Bot,
  ExternalLink,
  FilePenLine,
  Files,
  Folder,
  Globe,
  MessageSquare,
  Shield,
  ShieldAlert,
  Terminal,
} from "lucide-react";
import type { AgentAccess, AgentAccessBase, AgentAccessPaths } from "@mewvis/chat-contracts";
import type { ApplicationPermission, ApplicationPermissionStatus } from "@/api/applications";
import { cn } from "design-system/lib/utils";

type PermissionSummaryProps = {
  permissions: ApplicationPermission[];
  status: ApplicationPermissionStatus;
  agentAccess?: AgentAccess | null;
  className?: string;
};

const permissionMeta = {
  network: { label: "访问网络", shortLabel: "网络", icon: Globe },
  "application-data": { label: "读写应用数据", shortLabel: "应用数据", icon: Folder },
  "application-workspaces": { label: "创建和查询应用工作区", shortLabel: "应用工作区", icon: Folder },
  "workspace-files": { label: "读写工作区文件", shortLabel: "工作区文件", icon: Files },
  "open-external": { label: "打开外部内容", shortLabel: "外部内容", icon: ExternalLink },
  process: { label: "启动子进程", shortLabel: "子进程", icon: Terminal },
  chat: { label: "使用宿主聊天与模型", shortLabel: "聊天与模型", icon: MessageSquare },
  "chat-knowledge": { label: "在聊天中检索知识库", shortLabel: "知识库", icon: BookOpen },
  "embedded-views": { label: "运行应用内嵌沙箱视图", shortLabel: "内嵌视图", icon: Blocks },
} satisfies Record<ApplicationPermission, { label: string; shortLabel: string; icon: typeof Shield }>;

export const applicationPermissionLabel = (permission: ApplicationPermission) => permissionMeta[permission].label;

const baseLabels: Record<AgentAccessBase, string> = {
  workspace: "当前工作区",
  home: "用户目录",
  temp: "临时目录",
};
const pathLabels = (scope: AgentAccessPaths | undefined) =>
  scope === "all"
    ? ["全部路径"]
    : (scope ?? []).map(({ base, path }) => `${baseLabels[base]}${path ? `/${path}` : ""}`);
const chipClass =
  "inline-flex max-w-full items-center gap-1.5 rounded-md bg-muted/70 px-2 py-1 text-xs leading-4 text-foreground";

function DeclarationNotice({ status }: { status: ApplicationPermissionStatus }) {
  if (status === "declared") return null;
  return (
    <p
      className={cn(
        "flex items-start gap-2 text-xs leading-5",
        status === productId("-upgrade-required") ? "text-destructive" : "text-warning",
      )}
    >
      <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      {status === productId("-upgrade-required")
        ? "旧版清单缺少权限声明，升级后才能启用。"
        : `DSH 未提供 ${APP_DISPLAY_NAME} 权限声明，将按受信任模式运行。`}
    </p>
  );
}

export function ApplicationPermissionSummary({
  permissions,
  status,
  agentAccess: access,
  className,
}: PermissionSummaryProps) {
  const rows = [
    { label: "读取文件", icon: Files, values: pathLabels(access?.filesystem?.read) },
    { label: "写入及删除", icon: FilePenLine, values: pathLabels(access?.filesystem?.write) },
    {
      label: "访问网络",
      icon: Globe,
      values: access?.network?.hosts === "all" ? ["全部域名"] : (access?.network?.hosts ?? []),
    },
    { label: "执行命令", icon: Terminal, values: access?.process?.execute ? ["允许"] : [] },
  ];
  return (
    <div className={cn("space-y-4 text-left", className)}>
      <section className="space-y-2.5" aria-label="宿主能力">
        <div className="flex items-center gap-2 text-xs font-medium">
          <Blocks className="size-3.5 text-muted-foreground" aria-hidden="true" />
          宿主能力
          {status === "declared" && (
            <span className="ml-auto font-normal tabular-nums text-muted-foreground">{permissions.length} 项</span>
          )}
        </div>
        <DeclarationNotice status={status} />
        {permissions.length ? (
          <div className="flex flex-wrap gap-1.5">
            {permissions.map((permission) => {
              const { icon: Icon, label } = permissionMeta[permission];
              return (
                <span key={permission} className={chipClass}>
                  <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  {label}
                </span>
              );
            })}
          </div>
        ) : status === "declared" ? (
          <p className="text-xs text-muted-foreground">无需额外宿主能力</p>
        ) : null}
      </section>

      {(permissions.includes("chat") || access) && (
        <section className="border-t border-border/70 pt-4" aria-label="Agent 访问范围">
          <div className="mb-1 flex items-center gap-2 text-xs font-medium">
            <Bot className="size-3.5 text-muted-foreground" aria-hidden="true" />
            Agent 访问范围
          </div>
          <dl className="divide-y divide-border/50">
            {rows.map(({ label, icon: Icon, values }) => (
              <div key={label} className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-3 py-3">
                <dt className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
                  <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  {label}
                </dt>
                <dd className="flex min-w-0 flex-wrap gap-1.5">
                  {values.length ? (
                    values.map((value, index) => (
                      <span key={`${index}:${value}`} className={cn(chipClass, "break-all")}>
                        {value}
                      </span>
                    ))
                  ) : (
                    <span className="py-1 text-xs leading-4 text-muted-foreground">未申请</span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <p className="rounded-lg bg-muted/45 px-3 py-2.5 text-xs leading-5 text-muted-foreground">
            所有范围仍受宿主限制；三档权限和单次审批都不会扩大声明范围。
          </p>
        </section>
      )}
    </div>
  );
}
