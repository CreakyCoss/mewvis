import { useState } from "react";
import { FileTree, type FileTreeNode } from "design-system/components/ai-elements/file-tree";
import { InlineCitation } from "design-system/components/ai-elements/inline-citation";
import { Sources } from "design-system/components/ai-elements/sources";
import { StackTrace } from "design-system/components/ai-elements/stack-trace";
import { Terminal } from "design-system/components/ai-elements/terminal";
import { TestResults } from "design-system/components/ai-elements/test-results";
import { Attachment } from "design-system/components/ui/attachment";
import { Button } from "design-system/components/ui/button";
import { CodeBlock } from "design-system/components/ui/code-block";
import { MessageScroller } from "design-system/components/ui/message-scroller";
import { Questionnaire } from "design-system/components/ui/questionnaire";
import { CopyValue } from "../../ui";

const sources = [
  { id: "layout", title: "页面布局与间距", description: "默认密度下，内容两侧各留 20 px。" },
  { id: "inputs", title: "控件密度", description: "保持控件间距一致，触屏上增大点击范围。" },
];
function CitationDemo() {
  const [located, setLocated] = useState(false);
  return (
    <div className="grid w-full min-w-0 gap-2 text-label">
      <p className="leading-7">
        默认密度下，页面边距为 20 px
        <InlineCitation index={1} title="页面布局与间距" onOpen={() => setLocated(true)}>
          见设计手册中「基础布局」一节。
        </InlineCitation>
        。
      </p>
      {located && (
        <blockquote className="border-s-2 ps-3 text-muted-foreground" aria-label="原文摘录">
          标准密度下，内容两侧各留 20 px，相邻区块间距为 16 px。
          <Button type="button" variant="link" size="xs" onClick={() => setLocated(false)}>
            收起原文
          </Button>
        </blockquote>
      )}
    </div>
  );
}
function SourceDemo() {
  const [source, setSource] = useState("");
  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-2">
      <Sources defaultOpen items={sources} onOpen={setSource} />
      {source && (
        <output className="text-caption text-muted-foreground">
          已定位到「{sources.find((s) => s.id === source)?.title}」
        </output>
      )}
    </div>
  );
}

const tree: FileTreeNode[] = [
  {
    id: "src",
    name: "src",
    children: [
      { id: "app", name: "App.tsx", change: "modified" },
      { id: "styles", name: "theme.css", change: "added" },
    ],
  },
  { id: "notes", name: "README.md" },
];

function FilesDemo() {
  const [file, setFile] = useState("app");
  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-1">
      <FileTree items={tree} value={file} onValueChange={setFile} />
      <output className="px-1 text-caption text-muted-foreground">
        {{ src: "2 个文件", app: "更新了页面布局", styles: "加入明暗主题", notes: "使用说明" }[file]}
      </output>
    </div>
  );
}
function StackDemo() {
  const [location, setLocation] = useState("");
  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-2">
      <StackTrace
        message="未找到文档"
        frames={[
          { name: "loadDocument", location: "reader.ts:38" },
          { name: "open", location: "app.ts:12" },
        ]}
        onOpen={setLocation}
      />
      {location && <output className="text-caption text-muted-foreground">选中位置 {location}</output>}
    </div>
  );
}

function ResultsDemo() {
  const [passed, setPassed] = useState(false);
  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-2">
      <TestResults
        title="文档编辑器"
        defaultOpen
        results={[
          { id: "create", name: "新建草稿", status: "completed", durationMs: 16 },
          {
            id: "persistence",
            name: "文档保存",
            results: [
              { id: "manual", name: "手动保存", status: "completed", durationMs: 22 },
              {
                id: "save",
                name: "自动保存",
                durationMs: passed ? 28 : 1500,
                ...(passed
                  ? { status: "completed" as const }
                  : { status: "failed" as const, error: "等待保存回执超时" }),
              },
            ],
          },
        ]}
      />
      <Button variant="outline" size="sm" className="justify-self-start" onClick={() => setPassed(!passed)}>
        {passed ? "模拟失败" : "重跑失败用例"}
      </Button>
    </div>
  );
}
function TerminalDemo() {
  const [finished, setFinished] = useState(false);
  return (
    <Terminal
      command="pnpm build"
      output={finished ? "读取配置\n构建页面\n✓ 已输出 12 个模块" : "读取配置\n正在构建页面…"}
      actions={
        <Button size="xs" variant="ghost" onClick={() => setFinished(!finished)}>
          {finished ? "重放" : "完成构建"}
        </Button>
      }
    />
  );
}

function ScrollDemo() {
  const [start, setStart] = useState(21);
  const [end, setEnd] = useState(30);
  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-2">
      <div className="flex flex-wrap gap-1">
        <Button variant="outline" size="sm" disabled={start === 1} onClick={() => setStart(start - 10)}>
          加载更早消息
        </Button>
        <Button variant="outline" size="sm" onClick={() => setEnd(end + 1)}>
          追加一条
        </Button>
      </div>
      <MessageScroller className="h-40 rounded-control border bg-card" contentClassName="gap-0 py-1">
        {Array.from({ length: end - start + 1 }, (_, i) => start + i).map((n) => (
          <p className="px-3 py-2 text-label tabular-nums" key={n}>
            第 {n} 条消息
          </p>
        ))}
      </MessageScroller>
    </div>
  );
}
function AttachmentDemo() {
  const [state, setState] = useState<"ready" | "open" | "empty">("ready");
  return state === "empty" ? (
    <Button variant="outline" size="sm" onClick={() => setState("ready")}>
      添加示例附件
    </Button>
  ) : (
    <div className="grid min-w-0 grid-cols-1 gap-2">
      <Attachment
        name="设计手册.md"
        description="32 KB"
        onOpen={() => setState(state === "open" ? "ready" : "open")}
        onRemove={() => setState("empty")}
      />
      {state === "open" && <p className="text-label">布局使用统一的内边距和区块间距。</p>}
    </div>
  );
}
function QuestionDemo() {
  const [choice, setChoice] = useState("");
  const [answer, setAnswer] = useState("");
  return answer ? (
    <div className="flex flex-wrap items-center gap-2 text-label">
      <output>{answer}</output>
      <Button size="sm" variant="outline" onClick={() => setAnswer("")}>
        重新回答
      </Button>
    </div>
  ) : (
    <Questionnaire
      question="你希望如何查看结果？"
      options={[
        { value: "表格", label: "表格对照" },
        { value: "列表", label: "简短列表" },
      ]}
      value={choice}
      onValueChange={setChoice}
      onAnswer={(v) => setAnswer("已选择" + v)}
      onSkip={() => setAnswer("已跳过")}
    />
  );
}

const code = "const inset = 20;\nconst gap = 16;";
export const resources = {
  "inline-citation": <CitationDemo />,
  sources: <SourceDemo />,
  "file-tree": <FilesDemo />,
  terminal: <TerminalDemo />,
  "stack-trace": <StackDemo />,
  "test-results": <ResultsDemo />,
  "message-scroller": <ScrollDemo />,
  attachment: <AttachmentDemo />,
  "code-block": (
    <CodeBlock
      code={code}
      language="TypeScript"
      className="w-full"
      actions={
        <CopyValue value={code} label="复制代码块" className="app-touch-target">
          复制
        </CopyValue>
      }
    />
  ),
  questionnaire: <QuestionDemo />,
};
