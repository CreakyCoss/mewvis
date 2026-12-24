import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronRight,
  Copy,
  Files,
  FileText,
  FileUp,
  FolderMinus,
  ListChecks,
  LoaderCircle,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { Progress } from "design-system/components/ui/progress";
import type { KnowledgeJob } from "@mewvis/knowledge-sdk";
import type { KnowledgeWorkspace } from "../pages/workspace.js";
import { activeStates, errorText, jobLabels, kindLabels } from "./helpers.js";
import { useLoad } from "./resources.js";

type JobProps = {
  workspace: KnowledgeWorkspace;
  job: KnowledgeJob;
  titles: ReadonlyMap<string, string>;
};

// Group only the pages already loaded. Provider cursors and order stay untouched.
function groupJobs(jobs: readonly KnowledgeJob[]) {
  const active: KnowledgeJob[] = [];
  const history = new Map<string, KnowledgeJob[]>();
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  for (const job of [...jobs].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  )) {
    if (activeStates.has(job.state)) {
      active.push(job);
      continue;
    }
    const date = new Date(job.createdAt);
    const day = date.toDateString();
    const label =
      day === today.toDateString()
        ? "今天"
        : day === yesterday.toDateString()
          ? "昨天"
          : date.toLocaleDateString("zh-CN", {
              ...(date.getFullYear() !== today.getFullYear() && {
                year: "numeric",
              }),
              month: "long",
              day: "numeric",
            });
    if (!history.has(label)) history.set(label, []);
    history.get(label)!.push(job);
  }
  return { active, history };
}

function JobDetails({ workspace: w, job, titles }: JobProps) {
  const loaded = useLoad(
    useCallback(
      (signal: AbortSignal) =>
        w.client.jobs.get(
          { knowledgeBaseId: job.knowledgeBaseId, jobId: job.id },
          { signal },
        ),
      [w.client, job.knowledgeBaseId, job.id, job.updatedAt],
    ),
  );
  const data = loaded.data ?? job;
  const [copy, setCopy] = useState<"idle" | "copied" | "manual">("idle");
  const copyLabel = copy === "copied" ? "已复制任务 ID" : "复制任务 ID";
  useEffect(() => {
    if (copy !== "copied") return;
    const timer = setTimeout(() => setCopy("idle"), 1800);
    return () => clearTimeout(timer);
  }, [copy]);
  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(job.id);
      setCopy("copied");
    } catch {
      setCopy("manual");
    }
  };
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="knowledge-job-copy"
        title={copyLabel}
        aria-label={copyLabel}
        aria-live="polite"
        onClick={copyId}
      >
        {copy === "copied" ? (
          <Check className="size-3.5 knowledge-job-check" />
        ) : (
          <Copy className="size-3.5" />
        )}
      </Button>
      <div className="knowledge-job-detail">
        {copy === "manual" && (
          <p role="status">
            请手动复制任务 ID<code>{job.id}</code>
          </p>
        )}
        {loaded.error != null && (
          <p role="alert" className="knowledge-error">
            {errorText(loaded.error)}
          </p>
        )}
        {data.error && <p className="knowledge-error">{data.error.message}</p>}
        {data.result?.documents.map((item, index) => (
          <div className="knowledge-job-file" key={index}>
            <FileText size={14} />
            <span>
              {(item.documentId && titles.get(item.documentId)) ||
                `资料 ${index + 1}`}
            </span>
            {item.status === "succeeded" ? (
              <span className="knowledge-job-check" title="成功">
                <Check size={14} />
                <span className="sr-only">成功</span>
              </span>
            ) : item.status === "failed" ? (
              <span className="knowledge-error">失败</span>
            ) : (
              <span>已跳过</span>
            )}
            {item.error && (
              <p className="knowledge-error">{item.error.message}</p>
            )}
          </div>
        ))}
        {loaded.pending && !data.result && <p>正在读取详情…</p>}
      </div>
    </>
  );
}

const jobIcons = {
  import: FileUp,
  reindex: RefreshCw,
  "delete-documents": Trash2,
  "delete-base": FolderMinus,
};

function JobRow({
  workspace: w,
  job,
  titles,
  expanded,
  onToggle,
}: JobProps & {
  expanded: boolean;
  onToggle: () => void;
}) {
  const { total, processed, failed, skipped } = job.progress;
  const active = activeStates.has(job.state);
  const canCancel =
    active && job.state !== "cancelling" && w.can("jobs.cancel");
  const canExpand = w.can("jobs.get");
  const batch = (total ?? job.result?.documents.length ?? processed) > 1;
  const Icon = job.kind === "import" && batch ? Files : jobIcons[job.kind];
  const single = !active && total === 1 && job.result?.documents[0]?.documentId;
  const title = single && titles.get(single);
  const count =
    total == null
      ? `已处理 ${processed} 份`
      : `已处理 ${processed} / ${total} 份`;
  const summary = [
    title && kindLabels[job.kind],
    !title &&
      job.kind !== "delete-base" &&
      (total === processed ? `${processed} 份文档` : count),
    failed > 0 && total !== 1 && `${failed} 份失败`,
    skipped > 0 && `${skipped} 份跳过`,
  ]
    .filter(Boolean)
    .join(" · ");
  const cancel = () => {
    void w
      .run(async () =>
        w.accepted(
          await w.client.jobs.cancel(
            { knowledgeBaseId: job.knowledgeBaseId, jobId: job.id },
            w.mutationOptions(),
          ),
        ),
      )
      .catch(() => {});
  };
  const date = new Date(job.createdAt);
  const time = date.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return (
    <article className="knowledge-job" data-state={job.state}>
      <button
        type="button"
        className="knowledge-job-heading"
        disabled={!canExpand}
        aria-expanded={canExpand ? expanded : undefined}
        onClick={onToggle}
      >
        <span className="knowledge-job-marker">
          <Icon size={18} strokeWidth={1.75} />
        </span>
        <span className="knowledge-job-summary">
          <strong title={title || kindLabels[job.kind]}>
            {title || kindLabels[job.kind]}
          </strong>
          {!active && (
            <span className="knowledge-job-meta">
              <span className="knowledge-job-state">
                {jobLabels[job.state]}
              </span>
              {summary && <> · {summary}</>}
            </span>
          )}
        </span>
        {active ? (
          <span className="knowledge-job-state">{jobLabels[job.state]}</span>
        ) : (
          <time dateTime={job.createdAt} title={date.toLocaleString("zh-CN")}>
            {time}
          </time>
        )}
        {canExpand && (
          <span className="knowledge-job-toggle">
            <ChevronRight size={15} />
            <span className="sr-only">{expanded ? "收起" : "详情"}</span>
          </span>
        )}
      </button>
      {active && (
        <div className="knowledge-job-progress">
          {!!total && (
            <Progress
              aria-label="任务进度"
              aria-valuetext={count}
              value={Math.min(100, Math.round((processed / total) * 100))}
            />
          )}
          <span>
            {job.kind === "delete-base" || (total == null && !processed)
              ? time + " 提交"
              : count}
          </span>
          {canCancel && (
            <Button
              variant="ghost"
              size="xs"
              disabled={w.busy}
              onClick={cancel}
            >
              取消任务
            </Button>
          )}
        </div>
      )}
      {expanded && canExpand && (
        <JobDetails workspace={w} job={job} titles={titles} />
      )}
    </article>
  );
}

export function KnowledgeTasksPage({
  workspace: w,
}: {
  workspace: KnowledgeWorkspace;
}) {
  const [expanded, setExpanded] = useState("");
  const jobs = w.jobs;
  const titles = useMemo(
    () => new Map(w.documents.items.map((doc) => [doc.id, doc.title])),
    [w.documents.items],
  );
  const { active, history } = useMemo(
    () => groupJobs(jobs.items),
    [jobs.items],
  );
  const renderJob = (job: KnowledgeJob) => (
    <JobRow
      key={job.id}
      workspace={w}
      job={job}
      titles={titles}
      expanded={expanded === job.id}
      onToggle={() => setExpanded(expanded === job.id ? "" : job.id)}
    />
  );
  return (
    <aside className="knowledge-tasks" aria-label="任务">
      <header>
        <h2>最近任务</h2>
        <Button
          variant="ghost"
          size="icon-sm"
          title="刷新任务"
          aria-label="刷新任务"
          onClick={w.refreshJobs}
          disabled={jobs.pending}
        >
          <RefreshCw />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="关闭任务"
          aria-label="关闭任务"
          onClick={() => w.setView("workspace")}
        >
          <X />
        </Button>
      </header>
      <div className="knowledge-task-list">
        {!jobs.items.length && (
          <div className="knowledge-task-empty" role="status">
            {jobs.pending ? (
              <>
                <LoaderCircle className="knowledge-spin" />
                正在读取任务…
              </>
            ) : jobs.error ? (
              <>
                <strong>无法读取任务</strong>
                {errorText(jobs.error)}
              </>
            ) : (
              <>
                <ListChecks size={28} />
                <strong>还没有任务</strong>
                <p>导入、删除文档或重建索引后，可在这里查看进度。</p>
              </>
            )}
          </div>
        )}
        {active.length > 0 && (
          <section className="knowledge-jobs-active" aria-label="进行中的任务">
            {active.map(renderJob)}
          </section>
        )}
        {Array.from(history, ([day, items]) => (
          <section className="knowledge-job-day" key={day}>
            <h3>{day}</h3>
            {items.map(renderJob)}
          </section>
        ))}
        {jobs.hasMore && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void jobs.more()}
            disabled={jobs.pending}
          >
            加载更多任务
          </Button>
        )}
      </div>
    </aside>
  );
}
