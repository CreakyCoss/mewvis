import { useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, FileText, Library, PanelRight, Rows2, Ruler, LayoutPanelTop } from "lucide-react";
import { Chat } from "design-system/components/ai-elements/chat";
import { Message } from "design-system/components/ai-elements/message";
import { ModelSelector } from "design-system/components/ai-elements/model-selector";
import { Suggestion } from "design-system/components/ai-elements/suggestion";
import { Pane } from "design-system/components/layout/pane";
import { Stack } from "design-system/components/layout/stack";
import { SegmentedControl } from "design-system/components/segmented-control";
import { Button } from "design-system/components/ui/button";
import { Input } from "design-system/components/ui/input";
import { Textarea } from "design-system/components/ui/textarea";
import { ResizablePanelGroup, ResizableHandle, ResizablePanel } from "design-system/components/ui/resizable";
import { Table, TableBody, TableHeader, TableHead, TableCell, TableRow } from "design-system/components/ui/table";
import { models, AssistantMark } from "./ai-elements/Conversation";

const originals = [
  {
    name: "页面布局与间距",
    type: "MD",
    size: "1,280 字",
    date: "12 月 28 日",
    summary: "内容边距、区块之间的距离和嵌套分栏时的对齐规则。",
    question: "卡片之间应该留多少空间？",
    answer: "标准密度下，相邻区块的间距为 16 px，页面两侧各留 20 px。统一由父容器控制间距。",
  },
  {
    name: "图标使用规范",
    type: "PDF",
    size: "8 页",
    date: "12 月 25 日",
    summary: "常用图标的大小、线条粗细和按钮的交互范围。",
    question: "小图标需要多大的按钮？",
    answer: "图标可以保持紧凑。触屏上为每个操作预留至少 44 px 的点击范围。",
  },
  {
    name: "对话交互设计",
    type: "MD",
    size: "2,416 字",
    date: "12 月 23 日",
    summary: "记录流式输出、翻阅历史和回答中断时的交互。",
    question: "翻看历史时怎么处理新回复？",
    answer: "上翻时保留阅读位置，用户回到底部后恢复自动跟随。",
  },
  {
    name: "文件预览方案",
    type: "PDF",
    size: "12 页",
    date: "12 月 19 日",
    summary: "图片、音视频和文本文件的预览方式与异常状态。",
    question: "遇到无法预览的文件怎么办？",
    answer: "展示文件名、格式与大小，并提供可用的打开方式。由页面处理实际文件访问。",
  },
  {
    name: "表格与列表",
    type: "MD",
    size: "968 字",
    date: "12 月 16 日",
    summary: "比较属性、逐项阅读和批量操作时的展示建议。",
    question: "什么时候更适合用表格？",
    answer: "需要逐列对比日期或数量时使用表格。侧重阅读标题和摘要时可以用列表。",
  },
];

type DocumentInfo = (typeof originals)[number];

function DocumentTable({
  documents,
  selected,
  onSelect,
}: {
  documents: DocumentInfo[];
  selected: number;
  onSelect: (index: number) => void;
}) {
  return (
    <Table className="table-fixed text-label" aria-label="知识库文档">
      <TableHeader>
        <TableRow className="hover:bg-transparent [&_th]:h-8 [&_th]:text-caption [&_th]:text-muted-foreground">
          <TableHead>文档名称</TableHead>
          <TableHead className="hidden w-16 @min-[24rem]/docs:table-cell">格式</TableHead>
          <TableHead className="w-24 text-end">更新日期</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {documents.map((doc, index) => (
          <TableRow
            key={originals[index]!.name}
            aria-selected={selected === index}
            className="border-b-0 aria-selected:bg-primary-subtle"
          >
            <TableCell className="rounded-s-control p-0">
              <button
                type="button"
                aria-pressed={selected === index}
                className="app-control-focus flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-2 rounded-control px-2 text-left whitespace-normal focus-visible:-outline-offset-2 aria-pressed:font-medium aria-pressed:text-primary"
                onClick={() => onSelect(index)}
              >
                <FileText aria-hidden className="size-icon shrink-0 @max-[17rem]/docs:hidden" />
                <span className="min-w-0 wrap-anywhere">{doc.name.trim() || "未命名文档"}</span>
              </button>
            </TableCell>
            <TableCell className="hidden text-caption text-muted-foreground @min-[24rem]/docs:table-cell">
              {doc.type}
            </TableCell>
            <TableCell className="rounded-e-control text-end text-caption text-muted-foreground tabular-nums">
              {doc.date}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function DocumentForm({
  doc,
  original,
  onChange,
}: {
  doc: DocumentInfo;
  original: DocumentInfo;
  onChange: (doc: DocumentInfo) => void;
}) {
  const changed = doc.name !== original.name || doc.summary !== original.summary;
  return (
    <form
      aria-label="编辑文档"
      className="grid max-w-xl grid-cols-1 gap-group text-label"
      onSubmit={(e) => e.preventDefault()}
    >
      <label className="grid gap-1.5">
        文档名称
        <Input value={doc.name} maxLength={48} onChange={(event) => onChange({ ...doc, name: event.target.value })} />
      </label>
      <label className="grid gap-1.5">
        内容摘要
        <Textarea
          value={doc.summary}
          rows={3}
          maxLength={180}
          className="h-20 resize-none"
          onChange={(event) => onChange({ ...doc, summary: event.target.value })}
        />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-caption text-muted-foreground">编辑仅在本次预览中生效</span>
        <Button type="button" size="sm" variant="outline" disabled={!changed} onClick={() => onChange(original)}>
          重置文档
        </Button>
      </div>
    </form>
  );
}

const shapes = {
  rows: (
    <>
      <Rows2 aria-hidden />
      上下
    </>
  ),
  top: (
    <>
      <LayoutPanelTop aria-hidden />
      顶部通栏
    </>
  ),
  rail: (
    <>
      <PanelRight aria-hidden />
      右栏通高
    </>
  ),
};

export function Regions() {
  const [shape, setShape] = useState<keyof typeof shapes>("top");
  const [content, setContent] = useState<"table" | "form" | "chat">("table");
  const [documents, setDocuments] = useState(originals);
  const [measure, setMeasure] = useState(false);
  const [index, setIndex] = useState(0);
  const [model, setModel] = useState("deepseek");
  const [narrow, setNarrow] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [spacing, setSpacing] = useState({ x: 0, y: 0 });
  const current = documents[index]!;
  const next = (index + 1) % documents.length;

  useLayoutEffect(() => {
    const root = frame.current!;
    let request = 0;
    // Switching to stacked panes changes the observed height. Finish the
    // current resize pass before rearranging the children.
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(request);
      request = requestAnimationFrame(() => {
        if (!root.clientWidth) return;
        setNarrow(root.clientWidth < 540);
        const panel = root.querySelector('[data-slot="pane"]');
        if (!panel) return;
        const style = getComputedStyle(panel);
        const x = parseFloat(style.paddingInlineStart);
        const y = parseFloat(style.paddingBlockStart);
        setSpacing((previous) => (previous.x === x && previous.y === y ? previous : { x, y }));
      });
    });
    observer.observe(root);
    setNarrow(root.clientWidth < 540);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(request);
    };
  }, []);

  const header = (
    <Pane className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b">
      <span className="flex items-center gap-2 text-body font-semibold">
        <Library className="size-icon-lg text-primary" aria-hidden />
        设计知识库
      </span>
      <SegmentedControl
        label="内容区域"
        size="sm"
        options={{ table: "表格", form: "表单", chat: "AI 问答" }}
        value={content}
        onChange={setContent}
      />
    </Pane>
  );
  const body = (
    <Pane scroll={content !== "chat"} className="@container/docs flex-1">
      {content === "table" ? (
        <DocumentTable documents={documents} selected={index} onSelect={setIndex} />
      ) : content === "form" ? (
        <DocumentForm
          doc={current}
          original={originals[index]!}
          onChange={(updated) => setDocuments((rows) => rows.map((row, i) => (i === index ? updated : row)))}
        />
      ) : (
        <Chat
          label="知识库模拟问答"
          className="gap-2"
          header={
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="text-caption text-muted-foreground">问答示例</span>
              <ModelSelector options={models} value={model} onValueChange={setModel} />
            </div>
          }
          composer={<Suggestion onClick={() => setIndex(next)}>{documents[next]!.question}</Suggestion>}
        >
          <Message from="user">{current.question}</Message>
          <Message from="assistant" avatar={<AssistantMark />}>
            {current.answer}
          </Message>
        </Chat>
      )}
    </Pane>
  );
  const aside = (
    <Pane role="region" aria-label="文档详情" scroll className="grid h-full content-start gap-group bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-1 text-caption text-muted-foreground">
        文档详情
        <span className="flex">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="上一篇"
            onClick={() => setIndex((index + documents.length - 1) % documents.length)}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="下一篇" onClick={() => setIndex(next)}>
            <ChevronRight aria-hidden />
          </Button>
        </span>
      </div>
      <div className="grid gap-1.5 wrap-anywhere" aria-live={content === "form" ? "off" : "polite"}>
        <strong className="text-body font-medium">{current.name.trim() || "未命名文档"}</strong>
        <p className="text-label leading-relaxed text-muted-foreground">{current.summary.trim() || "暂无摘要"}</p>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-2 border-t pt-group text-caption tabular-nums [&_dd]:text-end [&_dt]:text-muted-foreground">
        <dt>格式</dt>
        <dd>{current.type}</dd>
        <dt>篇幅</dt>
        <dd>{current.size}</dd>
        <dt>更新日期</dt>
        <dd>{current.date}</dd>
      </dl>
    </Pane>
  );

  const split = shape !== "rows" && !narrow;
  return (
    <div className="region-demo grid w-full min-w-0 grid-cols-1 gap-3" ref={frame}>
      <Stack direction="row" justify="between" className="region-controls">
        <SegmentedControl label="区域排列" size="sm" options={shapes} value={shape} onChange={setShape} />
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="shrink-0 px-2 text-muted-foreground aria-pressed:bg-primary-subtle aria-pressed:text-primary"
          aria-label="显示间距"
          aria-pressed={measure}
          onClick={() => setMeasure(!measure)}
        >
          <Ruler aria-hidden />
          <span className="region-label">间距</span>
        </Button>
      </Stack>
      <div className="overflow-hidden rounded-panel border bg-card" data-measure={measure || undefined}>
        <Stack gap="none" className="region-frame">
          {(!split || shape === "top") && header}
          {split ? (
            <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
              <ResizablePanel minSize="54%">
                <Stack gap="none" className="h-full">
                  {shape === "rail" && header}
                  {body}
                </Stack>
              </ResizablePanel>
              <ResizableHandle withHandle aria-label="调节右栏宽度" />
              <ResizablePanel
                defaultSize="32%"
                minSize="180px"
                maxSize="46%"
                onResize={(size) => setWidth(Math.round(size.inPixels))}
              >
                {aside}
              </ResizablePanel>
            </ResizablePanelGroup>
          ) : (
            body
          )}
        </Stack>
        {!split && shape !== "rows" && <div className="border-t">{aside}</div>}
      </div>
      {measure && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <i className="size-2.5 rounded-xs bg-primary/40" />
            水平内边距 {spacing.x} px
          </span>
          <span className="flex items-center gap-1.5">
            <i className="size-2.5 rounded-xs bg-success/45" />
            垂直内边距 {spacing.y} px
          </span>
          {split && <output className="ms-auto tabular-nums">右栏 {width} px</output>}
        </div>
      )}
    </div>
  );
}
