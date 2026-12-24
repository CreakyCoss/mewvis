import {
  BookOpenText,
  ChevronsUpDown,
  ListChecks,
  Settings2,
  Upload,
} from "lucide-react";
import { Button } from "design-system/components/ui/button";
import type { KnowledgeWorkspace } from "../pages/workspace.js";
import { activeStates } from "./helpers.js";

export function BasePicker({
  workspace: w,
  subtitle,
}: {
  workspace: KnowledgeWorkspace;
  subtitle: string;
}) {
  return (
    <button
      className="knowledge-picker"
      aria-label="选择知识库"
      aria-haspopup="dialog"
      onClick={w.manageBases}
    >
      <span className="knowledge-icon-tile">
        <BookOpenText size={19} />
      </span>
      <span>
        <strong title={w.base?.name}>{w.base?.name}</strong>
        <small title={subtitle}>{subtitle}</small>
      </span>
      <ChevronsUpDown size={16} />
    </button>
  );
}

export function WorkspaceActions({
  workspace: w,
  manage = true,
  upload = false,
}: {
  workspace: KnowledgeWorkspace;
  manage?: boolean;
  upload?: boolean;
}) {
  const pending = w.jobs.items.filter((job) =>
    activeStates.has(job.state),
  ).length;
  return (
    <>
      {manage && (
        <Button variant="ghost" size="sm" onClick={w.manageBases}>
          <Settings2 />
          管理知识库
        </Button>
      )}
      {upload && w.canImport() && (
        <Button
          size="sm"
          onClick={() => w.setDialog({ kind: "import", base: w.base! })}
        >
          <Upload />
          导入文档
        </Button>
      )}
      {w.can("jobs.list") && (
        <Button
          variant="ghost"
          size="sm"
          aria-label="任务"
          aria-expanded={w.view === "tasks"}
          onClick={() => w.setView(w.view === "tasks" ? "workspace" : "tasks")}
        >
          <ListChecks />
          任务
          {pending > 0 && <span className="knowledge-badge">{pending}</span>}
        </Button>
      )}
    </>
  );
}
