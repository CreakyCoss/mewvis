import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { Chat } from "design-system/components/ai-elements/chat";
import { Context } from "design-system/components/ai-elements/context";
import { Message } from "design-system/components/ai-elements/message";
import { ModelSelector } from "design-system/components/ai-elements/model-selector";
import { PromptInput } from "design-system/components/ai-elements/prompt-input";
import { Suggestion } from "design-system/components/ai-elements/suggestion";
import { SegmentedControl } from "design-system/components/segmented-control";
import { Attachment } from "design-system/components/ui/attachment";
import { Button } from "design-system/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "design-system/components/ui/select";
import { CopyValue } from "../../ui";

export const models = [
  { value: "deepseek", label: "DeepSeek V3", selectedLabel: "DeepSeek", group: "DeepSeek" },
  { value: "r1", label: "DeepSeek R1", group: "DeepSeek" },
  { value: "qwen", label: "Qwen3", group: "通义千问" },
  { value: "local", label: "本地模型", description: "服务未连接", group: "本地", disabled: true },
];

export function AssistantMark() {
  return (
    <span className="grid size-7 place-items-center rounded-control bg-primary-subtle text-primary">
      <Sparkles className="size-icon" aria-hidden />
    </span>
  );
}

function ModelDemo({ compact = false }) {
  const [model, setModel] = useState("deepseek");
  const [effort, setEffort] = useState("auto");
  const [mode, setMode] = useState<"normal" | "empty" | "missing" | "disabled">("normal");
  const choices = mode === "empty" ? [] : mode === "missing" ? models.filter((m) => m.value !== "deepseek") : models;
  return (
    <div className="flex min-w-0 flex-col items-center gap-group">
      <div className="flex max-w-full flex-wrap items-center justify-center gap-1 rounded-control border bg-card p-1">
        <ModelSelector options={choices} value={model} onValueChange={setModel} disabled={mode === "disabled"} />
        <Select
          value={effort}
          onValueChange={setEffort}
          disabled={mode === "disabled" || !choices.some((item) => item.value === model)}
        >
          <SelectTrigger size="sm" aria-label="推理强度" className="w-auto border-0 bg-muted shadow-none">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">自动</SelectItem>
            <SelectItem value="low">快速</SelectItem>
            <SelectItem value="high">深入</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {!compact && (
        <SegmentedControl
          label="模型状态"
          value={mode}
          options={{ normal: "可选", empty: "无模型", missing: "选项失效", disabled: "禁用" }}
          onChange={(next) => {
            if (next === "missing") setModel("deepseek");
            setMode(next);
          }}
        />
      )}
    </div>
  );
}

function ContextDemo() {
  return (
    <Context used={12480} capacity={32000}>
      <dl className="grid grid-cols-[1fr_auto] gap-2 border-t pt-3 text-caption tabular-nums">
        <dt>历史消息</dt>
        <dd>8,480</dd>
        <dt>参考文档</dt>
        <dd>3,200</dd>
        <dt>系统提示</dt>
        <dd>800</dd>
      </dl>
    </Context>
  );
}

const introduction = "已整理好设计手册。你想从哪里开始？";
const suggestions = ["总结布局规则", "列出关键组件"];
const replies = [
  "先确定区域排列，再放入内容。用容器统一两侧留白，相邻区块用相同间距。需要调整宽度时，再加入可拖动的分隔条。",
  "Stack 负责排列，Pane 负责留白，Resizable 负责调整区域大小。页面可以自由选择放表格、表单或对话。",
];
type Row = { from: "user" | "assistant"; text: string };

function ChatDemo({ compact = false }) {
  const [model, setModel] = useState("deepseek");
  const [draft, setDraft] = useState("");
  const [rows, setRows] = useState<Row[]>([{ from: "assistant", text: introduction }]);
  const [reply, setReply] = useState("");
  const [length, setLength] = useState(0);
  function submit(text: string) {
    setRows((current) => [...current, { from: "user", text }]);
    setLength(0);
    setDraft("");
    setReply((text.includes("组件") ? replies[1] : replies[0])!);
  }
  useEffect(() => {
    if (!reply) return;
    if (length >= reply.length) {
      setRows((current) => [...current, { from: "assistant", text: reply }]);
      setReply("");
      return;
    }
    const timer = window.setTimeout(() => setLength((n) => n + 2), 65);
    return () => window.clearTimeout(timer);
  }, [length, reply]);
  function stop() {
    setRows((current) => [...current, { from: "assistant", text: reply.slice(0, length) + " · 已停止" }]);
    setReply("");
  }
  const controls = (
    <PromptInput
      value={draft}
      onValueChange={setDraft}
      onSubmit={submit}
      placeholder="输入问题，试用模拟回复"
      busy={!!reply}
      onStop={stop}
      toolbar={<ModelSelector options={models} value={model} onValueChange={setModel} disabled={!!reply} />}
    />
  );
  return (
    <Chat
      className={compact ? "h-44 gap-2" : "h-[min(30rem,64dvh)] min-h-80"}
      composer={
        compact ? <PromptInput value="" onValueChange={setDraft} onSubmit={submit} placeholder="输入问题" /> : controls
      }
      header={
        !compact && (
          <div className="flex flex-wrap items-center justify-between gap-1 text-label">
            <strong className="font-medium">设计手册 · 模拟对话</strong>
            <ContextDemo />
          </div>
        )
      }
    >
      {rows.map(({ from, text }, index) => (
        <Message key={index} from={from} avatar={from === "assistant" && <AssistantMark />}>
          {text}
        </Message>
      ))}
      {rows.length === 1 && !compact && (
        <div className="flex flex-wrap gap-2">
          {suggestions.map((text) => (
            <Suggestion key={text} onClick={() => setDraft(text)}>
              {text}
            </Suggestion>
          ))}
        </div>
      )}
      {reply && (
        <Message key={rows.length} from="assistant" avatar={<AssistantMark />}>
          {reply.slice(0, length) || "正在整理…"}
        </Message>
      )}
    </Chat>
  );
}

function PromptDemo() {
  const [text, setText] = useState("");
  const [attached, setAttached] = useState(false);
  const [last, setLast] = useState("");
  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-2">
      <PromptInput
        value={text}
        onValueChange={setText}
        onSubmit={(value) => {
          setLast(value + (attached ? " · 设计手册.pdf" : ""));
          setText("");
          setAttached(false);
        }}
        attachments={attached && <Attachment name="设计手册.pdf" onRemove={() => setAttached(false)} />}
        toolbar={
          <Button variant="ghost" size="sm" disabled={attached} onClick={() => setAttached(true)}>
            附加示例文档
          </Button>
        }
      />
      {last && <output className="text-caption text-muted-foreground wrap-anywhere">已提交「{last}」</output>}
    </div>
  );
}

function SuggestionDemo() {
  const [suggestion, setSuggestion] = useState("");
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-center gap-2">
      {suggestions.map((item) => (
        <Suggestion key={item} onClick={() => setSuggestion(item)}>
          {item}
        </Suggestion>
      ))}
      {suggestion && (
        <output className="w-full text-center text-caption text-muted-foreground">已选「{suggestion}」</output>
      )}
    </div>
  );
}

const answer = "标准密度下，页面边距为 20 px。";

export const conversations = {
  chat: <ChatDemo />,
  message: (
    <div className="grid w-full min-w-0 grid-cols-1 gap-3">
      <Message from="user">页面两边留多宽？</Message>
      <Message
        from="assistant"
        author="设计助手"
        avatar={<AssistantMark />}
        meta="10:24"
        actions={
          <CopyValue value={answer} label="复制回复" className="app-touch-target">
            复制
          </CopyValue>
        }
      >
        {answer}
      </Message>
    </div>
  ),
  "prompt-input": <PromptDemo />,
  "model-selector": <ModelDemo />,
  suggestion: <SuggestionDemo />,
  context: <ContextDemo />,
};
export const conversationThumbnails = { chat: <ChatDemo compact />, "model-selector": <ModelDemo compact /> };
