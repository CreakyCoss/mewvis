import { useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  Database,
  ListChecks,
  PanelLeft,
  Plus,
  Search,
  Settings2,
  Upload,
  Activity,
  AlertCircle,
  X,
} from "lucide-react";
import { Input } from "design-system/components/ui/input";
import { Button } from "design-system/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "design-system/components/ui/dropdown-menu";
import { KnowledgeMenu } from "./layers.js";
import { activeStates } from "./helpers.js";
import {
  connectionError,
  type useProviderConnections,
} from "../hooks/use-provider-connections.js";
import type { KnowledgeWorkspace } from "../pages/workspace.js";

export function WorkspaceToolbar({
  workspace: w,
  connections,
}: {
  workspace: KnowledgeWorkspace;
  connections: ReturnType<typeof useProviderConnections>;
}) {
  const [switching, setSwitching] = useState(false);
  const { active, profiles, manageConnections, showSettings, select } =
    connections;
  const { managing } = w;
  const probe = w.connection.data?.probe;
  const canCreate = w.globalCan("bases.create");
  const canManage =
    canCreate ||
    w.bases.hasMore ||
    w.bases.items.length > 1 ||
    ["bases.update", "bases.reindex", "bases.delete"].some(w.globalCan);
  const bases =
    w.base && !w.bases.items.some((b) => b.id === w.baseId)
      ? [w.base, ...w.bases.items]
      : w.bases.items;
  const needsAttention = w.jobs.items.filter(
    (job) =>
      activeStates.has(job.state) ||
      job.state === "failed" ||
      job.state === "partially_succeeded",
  ).length;
  const selectProfile = async (id: string) => {
    const profile = profiles.find((p) => p.id === id);
    if (!profile || id === active?.id) return;
    setSwitching(true);
    try {
      await select(profile);
    } catch (reason) {
      w.setNotice({ tone: "error", text: connectionError(reason) });
    } finally {
      setSwitching(false);
    }
  };
  return (
    <div
      className="knowledge-context-toolbar"
      role="group"
      aria-label="知识库工具栏"
    >
      {managing ? (
        <Button
          variant="ghost"
          size="icon-sm"
          title="返回工作台"
          aria-label="返回工作台"
          onClick={w.closeManager}
        >
          <ArrowLeft />
        </Button>
      ) : (
        w.base &&
        w.can("documents.list") &&
        w.can("documents.get") && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={w.sidebar ? "收起文档导航" : "展开文档导航"}
            aria-expanded={w.sidebar}
            onClick={w.toggleSidebar}
          >
            <PanelLeft />
          </Button>
        )
      )}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className="knowledge-picker"
            aria-label="切换供应商连接"
            disabled={switching}
          >
            <Database />
            <span>{switching ? "切换中…" : active?.name}</span>
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <KnowledgeMenu align="start">
          <DropdownMenuRadioGroup
            value={active?.id ?? ""}
            onValueChange={(id) => void selectProfile(id)}
          >
            {profiles.map((p) => (
              <DropdownMenuRadioItem key={p.id} value={p.id}>
                {p.name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          {manageConnections && (
            <DropdownMenuItem onSelect={showSettings}>
              <Settings2 />
              管理供应商
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => w.setDialog({ kind: "status" })}>
            <Activity />
            连接状态
          </DropdownMenuItem>
        </KnowledgeMenu>
      </DropdownMenu>
      {probe && probe.status !== "ready" && (
        <Button
          variant="ghost"
          className="knowledge-warning"
          onClick={() => w.setDialog({ kind: "status" })}
        >
          <AlertCircle />
          {probe.status === "degraded" ? "部分能力可用" : "服务不可用"}
        </Button>
      )}
      {!managing && (bases.length > 0 || w.bases.hasMore) && (
        <>
          <span className="knowledge-muted">/</span>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className="knowledge-picker"
                aria-label="选择知识库"
              >
                <BookOpen />
                <span>{w.base?.name ?? "选择知识库"}</span>
                <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <KnowledgeMenu align="start">
              <DropdownMenuRadioGroup
                value={w.baseId}
                onValueChange={w.selectBase}
              >
                {bases.map((base) => (
                  <DropdownMenuRadioItem key={base.id} value={base.id}>
                    {base.name}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              {w.bases.hasMore && (
                <DropdownMenuItem
                  disabled={w.bases.pending}
                  onSelect={(event) => {
                    event.preventDefault();
                    void w.bases.more();
                  }}
                >
                  加载更多知识库
                </DropdownMenuItem>
              )}
              {canManage && <DropdownMenuSeparator />}
              {canCreate && (
                <DropdownMenuItem
                  onSelect={() => w.setDialog({ kind: "create-base" })}
                >
                  <Plus />
                  新建知识库
                </DropdownMenuItem>
              )}
              {canManage && (
                <DropdownMenuItem onSelect={w.manageBases}>
                  <Settings2 />
                  管理知识库
                </DropdownMenuItem>
              )}
            </KnowledgeMenu>
          </DropdownMenu>
        </>
      )}
      {managing && (
        <>
          <span className="knowledge-muted">/</span>
          <h1 className="knowledge-manager-title">
            管理知识库{" "}
            <span>
              {w.matchingBases.length}
              {w.bases.hasMore ? "+" : ""}
            </span>
          </h1>
        </>
      )}
      <div className="knowledge-context-actions">
        {managing ? (
          <>
            <div className="knowledge-filter">
              <Search size={16} />
              <Input
                aria-label="搜索知识库"
                placeholder="搜索名称或描述"
                value={w.managerFilter}
                onChange={(event) => w.setManagerFilter(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && w.managerFilter) {
                    event.stopPropagation();
                    w.setManagerFilter("");
                  }
                }}
              />
              {w.managerFilter && (
                <Button
                  aria-label="清空搜索"
                  size="icon-xs"
                  variant="ghost"
                  onClick={() => w.setManagerFilter("")}
                >
                  <X />
                </Button>
              )}
            </div>
            {canCreate && (
              <Button onClick={() => w.setDialog({ kind: "create-base" })}>
                <Plus />
                新建知识库
              </Button>
            )}
          </>
        ) : (
          <>
            {w.base && w.can("search") && w.showReader && (
              <Button
                variant={w.view === "search" ? "secondary" : "ghost"}
                aria-expanded={w.view === "search"}
                onClick={() =>
                  w.setView(w.view === "search" ? "workspace" : "search")
                }
              >
                <Search />
                检索
              </Button>
            )}
            {w.base && w.can("jobs.list") && (
              <Button
                variant={w.view === "tasks" ? "secondary" : "ghost"}
                aria-label="任务"
                aria-expanded={w.view === "tasks"}
                onClick={() =>
                  w.setView(w.view === "tasks" ? "workspace" : "tasks")
                }
              >
                <ListChecks />
                任务
                {needsAttention > 0 && (
                  <span className="knowledge-badge">{needsAttention}</span>
                )}
              </Button>
            )}
            {w.base && w.canImport() && (
              <Button
                onClick={() => w.setDialog({ kind: "import", base: w.base! })}
              >
                <Upload />
                导入文档
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
