import { useEffect, useState } from "react";
import { ChainOfThought } from "design-system/components/ai-elements/chain-of-thought";
import { Checkpoint } from "design-system/components/ai-elements/checkpoint";
import { Confirmation } from "design-system/components/ai-elements/confirmation";
import { Plan } from "design-system/components/ai-elements/plan";
import { Queue } from "design-system/components/ai-elements/queue";
import { Reasoning } from "design-system/components/ai-elements/reasoning";
import { Subagent } from "design-system/components/ai-elements/subagent";
import { Task } from "design-system/components/ai-elements/task";
import { Tool } from "design-system/components/ai-elements/tool";
import { Button } from "design-system/components/ui/button";
import { CodeBlock } from "design-system/components/ui/code-block";
import { SegmentedControl } from "design-system/components/segmented-control";
import { Trace, type TraceStatus } from "design-system/components/ui/trace";

function TraceDemo() {
  const [status, setStatus] = useState<TraceStatus>("running");
  return (
    <div className="grid w-full min-w-0 grid-cols-1 justify-items-center gap-3">
      <Trace title="更新索引" status={status}>
        {
          {
            pending: "等待处理",
            running: "已读取 8 / 12 篇文档",
            completed: "已索引全部 12 篇文档",
            failed: "文档不可用，请稍后再试",
          }[status]
        }
      </Trace>
      <SegmentedControl
        label="过程状态"
        size="sm"
        value={status}
        onChange={setStatus}
        options={{ pending: "等待", running: "进行", completed: "完成", failed: "失败" }}
      />
    </div>
  );
}

function ToolDemo() {
  const [failed, setFailed] = useState(true);
  return (
    <Tool
      name="查询知识库"
      status={failed ? "failed" : "completed"}
      input={<CodeBlock code={'{ "query": "导航规范" }'} wrap />}
      output={failed ? "请求超时，未获取文档。" : "找到 3 篇文档。"}
    >
      {failed && (
        <Button type="button" size="sm" variant="outline" onClick={() => setFailed(false)}>
          重新查询
        </Button>
      )}
    </Tool>
  );
}

function ConfirmationDemo() {
  const [decision, setDecision] = useState<boolean>();
  const [status, setStatus] = useState<"pending" | "accepted" | "rejected">("pending");
  useEffect(() => {
    if (decision === undefined) return;
    const timer = window.setTimeout(() => setStatus(decision ? "accepted" : "rejected"), 420);
    return () => window.clearTimeout(timer);
  }, [decision]);
  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-2">
      <Confirmation
        title="允许读取当前文档？"
        status={decision !== undefined && status === "pending" ? "submitting" : status}
        onDecision={setDecision}
      >
        仅读取「页面布局与间距」，用于生成摘要。
      </Confirmation>
      {status !== "pending" && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="justify-self-end"
          onClick={() => {
            setDecision(undefined);
            setStatus("pending");
          }}
        >
          重新选择
        </Button>
      )}
    </div>
  );
}

function CheckpointDemo() {
  const [restored, setRestored] = useState(false);
  return (
    <div className="w-full min-w-0">
      <Checkpoint
        title="调整目录前"
        meta={restored ? "已恢复此版本" : "初稿 · 10:20"}
        {...(!restored && { onRestore: () => setRestored(true) })}
      />
      {restored && (
        <Button type="button" className="mt-2" size="sm" variant="ghost" onClick={() => setRestored(false)}>
          撤销恢复
        </Button>
      )}
    </div>
  );
}

const steps = ["收集来源", "核对引用", "编写摘要"];
function PlanDemo() {
  const [done, setDone] = useState(1);
  return (
    <Plan
      title="整理设计手册"
      tasks={steps.map((title, i) => ({
        id: title,
        title,
        status: i < done ? "completed" : i === done ? "running" : "pending",
      }))}
    >
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="justify-self-start"
        onClick={() => setDone(done === steps.length ? 0 : done + 1)}
      >
        {done === steps.length ? "重新开始" : "完成当前步骤"}
      </Button>
    </Plan>
  );
}

function TaskDemo() {
  const [ok, setOk] = useState(false);
  return (
    <Task
      title="生成文档预览"
      status={ok ? "completed" : "failed"}
      className="w-full"
      actions={
        <Button type="button" variant="outline" size="sm" onClick={() => setOk(!ok)}>
          {ok ? "重置任务" : "重试任务"}
        </Button>
      }
    >
      {ok ? "已生成 3 张预览" : "连接超时"}
    </Task>
  );
}

const waiting = steps.map((title) => ({ id: title, title }));
function QueueDemo() {
  const [items, setItems] = useState(waiting);
  return items.length ? (
    <Queue
      label="待处理任务"
      items={items}
      onRemove={(id) => setItems(items.filter((item) => item.id !== id))}
      onMove={(id, index) => {
        const next = items.filter((item) => item.id !== id);
        next.splice(
          index,
          0,
          items.find((item) => item.id === id)!,
        );
        setItems(next);
      }}
    />
  ) : (
    <Button type="button" size="sm" variant="outline" onClick={() => setItems(waiting)}>
      重新排队
    </Button>
  );
}

export const activity = {
  reasoning: (
    <Reasoning status="completed" seconds={4}>
      已核对 3 篇规范，合并了两处重复说明。
    </Reasoning>
  ),
  "chain-of-thought": (
    <ChainOfThought status="completed" defaultOpen>
      <span>检索设计手册</span>
      <span>对照 3 个来源</span>
      <span>整理间距建议</span>
    </ChainOfThought>
  ),
  tool: <ToolDemo />,
  confirmation: <ConfirmationDemo />,
  checkpoint: <CheckpointDemo />,
  plan: <PlanDemo />,
  task: <TaskDemo />,
  queue: <QueueDemo />,
  subagent: (
    <Subagent name="资料助手" task="检查文档中的引用" status="completed" meta="8 秒">
      已核对 5 条引用，其中 1 条需要更新链接。
    </Subagent>
  ),
  trace: <TraceDemo />,
};
