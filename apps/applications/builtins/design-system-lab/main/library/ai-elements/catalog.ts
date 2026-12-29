import { sample } from "../sample.ts";

function ai<const Id extends string>(
  id: Id,
  title: string,
  symbol: string,
  jsx: string,
  options: Parameters<typeof sample>[4] = {},
) {
  return sample(id, title, symbol, jsx, { ...options, directory: "ai-elements/" });
}

const react = 'import { useState } from "react";';
const prompt = 'import { PromptInput } from "design-system/components/ai-elements/prompt-input";';

export const aiSections = [
  {
    title: "对话与输入",
    description: "试用消息、输入区和模型菜单。示例只使用本地数据，可自由替换其中的控件。",
    items: [
      ai(
        "chat",
        "对话窗口",
        "Chat",
        `<Chat className="h-96" composer={
  <PromptInput value={draft} onValueChange={setDraft}
    onSubmit={text => {
      setRows(previous => [...previous, text])
      setDraft("")
    }} />
}>
  {rows.map((text, i) => (
    <Message key={i} from={i === 0 ? "assistant" : "user"}>{text}</Message>
  ))}
</Chat>`,
        {
          extra: react + "\n" + prompt + '\nimport { Message } from "design-system/components/ai-elements/message";',
          setup: `const [draft, setDraft] = useState("");
const [rows, setRows] = useState(["今天想了解什么？"]);`,
          keywords: "会话 聊天 面板 对话框 Conversation ChatPanel 助手",
          hint: "试着发送消息、停止模拟回复或返回最新消息。代码只演示区域组合，历史和发送结果由使用方维护。",
        },
      ),
      ai(
        "message",
        "消息气泡",
        "Message",
        `<div className="grid gap-3">
  <Message from="user">有哪些更新？</Message>
  <Message from="assistant" author="资料助手" meta="10:20">
    已整理出两条变更。
  </Message>
</div>`,
        {
          keywords: "Bubble MessageActions 头像 回答 操作栏",
          hint: "通过 avatar、meta 和 actions 组合署名和操作。正文可放入 Markdown、引用或工具结果。",
        },
      ),
      ai(
        "prompt-input",
        "提示输入框",
        "PromptInput",
        `<div className="grid gap-2">
  <PromptInput value={text} onValueChange={setText}
    toolbar={<span>本地草稿</span>}
    onSubmit={value => { setSent(value); setText("") }} />
  {sent && <output>已提交 {sent}</output>}
</div>`,
        {
          extra: react,
          setup: `const [text, setText] = useState("");
const [sent, setSent] = useState("");`,
          keywords: "Composer PromptInputFrame 发送 停止 附件 草稿 聊天",
          hint: "Enter 发送，Shift + Enter 换行。输入法确认不会误发。复杂编辑器可直接组合 PromptInputFrame。",
        },
      ),
      ai(
        "model-selector",
        "模型选择",
        "ModelSelector",
        `<ModelSelector options={models} value={model}
  onValueChange={setModel} />`,
        {
          extra: react,
          setup: `const models = [
  { value: "fast", label: "快速回答", group: "常用" },
  { value: "deep", label: "深度分析", group: "常用" },
];
const [model, setModel] = useState("fast");`,
          keywords: "ModelPicker 模型选择器 服务商 选项 推理强度 思考",
          hint: "菜单只回传选项的 value。没有可用模型或已选项失效时，保留原值并提示，重新选择由使用方决定。",
        },
      ),
      ai(
        "suggestion",
        "快捷建议",
        "Suggestion",
        `<div>
  <Suggestion onClick={() => setDraft("提炼三条要点")}>提炼三条要点</Suggestion>
  <output>{draft}</output>
</div>`,
        {
          extra: react,
          setup: 'const [draft, setDraft] = useState("");',
          keywords: "建议问题 快捷回复 引导 问答",
        },
      ),
      ai(
        "context",
        "上下文用量",
        "Context",
        `<Context used={4800} capacity={16000}>
  <span>历史消息 3,600 · 附件 1,200</span>
</Context>`,
        {
          keywords: "tokens 窗口 占比 上限 统计",
          hint: "展开查看容量和明细。用量和上限由调用方提供，超出上限时保留真实百分比。",
        },
      ),
    ],
  },
  {
    title: "过程与确认",
    description: "展开已公开的步骤和工具结果，处理确认或回到之前的节点。",
    items: [
      ai(
        "reasoning",
        "过程摘要",
        "Reasoning",
        `<Reasoning status="completed" seconds={3}>
  已对照三个来源，并合并了两处重复内容。
</Reasoning>`,
        { keywords: "思考 概要 折叠 耗时", hint: "进行中自动展开。手动展开或收起后，状态变化会保留你的选择。" },
      ),
      ai(
        "chain-of-thought",
        "执行步骤",
        "ChainOfThought",
        `<ChainOfThought status="completed" defaultOpen>
  <span>查找相关文档</span>
  <span>核对来源</span>
  <span>生成摘要</span>
</ChainOfThought>`,
        { keywords: "时间线 过程 步骤 活动" },
      ),
      ai(
        "tool",
        "工具调用",
        "Tool",
        `<Tool name="查询知识库" status="completed"
  input="界面密度" output="找到 3 个文档" />`,
        {
          keywords: "函数 调用 参数 结果 失败 重试",
          hint: "只传入适合展示的输入和输出。重试操作、执行结果和权限由页面处理。",
        },
      ),
      ai(
        "confirmation",
        "操作确认",
        "Confirmation",
        `<Confirmation title="允许读取当前文档？" status={status}
  onDecision={allow => setStatus(allow ? "accepted" : "rejected")}>
  仅用于这次摘要。
</Confirmation>`,
        {
          extra: react,
          setup: `const [status, setStatus] = useState<"pending" | "accepted" | "rejected">("pending");`,
          keywords: "授权 允许 拒绝 审批",
          hint: "选择只触发回调。等待外部结果时可传 submitting，防止重复操作。",
        },
      ),
      ai(
        "checkpoint",
        "检查点",
        "Checkpoint",
        `<Checkpoint title="初稿" meta={restored ? "已恢复" : "10:20"}
  onRestore={() => setRestored(true)} />`,
        {
          extra: react,
          setup: "const [restored, setRestored] = useState(false);",
          keywords: "历史 版本 回滚 恢复",
        },
      ),
    ],
  },
  {
    title: "任务与协作",
    description: "组合计划、排队中的工作及不同助手的任务进度。",
    items: [
      ai(
        "plan",
        "执行计划",
        "Plan",
        `<Plan title="整理资料" tasks={[
  { id: "a", title: "查找参考", status: "completed" },
  { id: "b", title: "编写摘要", status: "running" },
]} />`,
        { keywords: "工作计划 进度 清单" },
      ),
      ai(
        "task",
        "任务项",
        "Task",
        `<Task status="running" title="分析资料">
  正在核对第 2 份文件
</Task>`,
        { keywords: "任务 进行中 状态" },
      ),
      ai(
        "queue",
        "任务队列",
        "Queue",
        `<Queue label="等待执行" items={items}
  onRemove={id => setItems(items.filter(item => item.id !== id))} />`,
        {
          extra: react,
          setup: `const [items, setItems] = useState([
  { id: "a", title: "提取要点" },
  { id: "b", title: "准备提纲" },
]);`,
          keywords: "排队 排序 移动 待处理",
          hint: "上移、下移和移除只发出操作请求。onMove 接收记录 ID 和从 0 开始的目标位置。",
        },
      ),
      ai(
        "subagent",
        "子智能体",
        "Subagent",
        `<Subagent name="资料助手" task="检查引用" status="completed">
  3 条引用均可定位到原文。
</Subagent>`,
        { keywords: "协同 子任务 Agent 执行者" },
      ),
    ],
  },
  {
    title: "引用与来源",
    description: "从正文中的引用标记追溯到具体资料。",
    items: [
      ai(
        "inline-citation",
        "行内引用",
        "InlineCitation",
        `<p>默认边距为 20 px。
  <InlineCitation index={1} title="设计规范">
    详见「布局与间距」一节。
  </InlineCitation>
</p>`,
        {
          keywords: "出处 悬浮 引注 原文",
          hint: "悬停预览摘要，点击或按 Enter 展开来源。通过 onOpen 连接查看原文的操作。",
        },
      ),
      ai(
        "sources",
        "来源列表",
        "Sources",
        `<Sources items={[
  { id: "a", title: "设计规范", description: "布局与间距" },
  { id: "b", title: "界面规范", description: "控件密度" },
]} />`,
        { keywords: "资料 参考 引用 知识库" },
      ),
    ],
  },
  {
    title: "开发与产物",
    description: "浏览文件变更、命令输出、错误和测试结果。",
    items: [
      ai(
        "file-tree",
        "文件变更树",
        "FileTree",
        `<FileTree value={file} onValueChange={setFile} items={[
  { id: "src", name: "src", children: [
    { id: "app", name: "App.tsx", change: "modified" },
    { id: "ui", name: "ui.tsx", change: "added" },
  ] },
]} />`,
        {
          extra: react,
          setup: 'const [file, setFile] = useState("app");',
          keywords: "文件树 目录 新增 修改 删除 键盘",
        },
      ),
      ai("terminal", "终端输出", "Terminal", `<Terminal command="pnpm test" output={"开始检查\\n全部通过"} />`, {
        keywords: "命令 日志 控制台",
        hint: "以纯文本显示输出，不会运行命令。向上翻阅时暂停跟随。",
      }),
      ai(
        "stack-trace",
        "错误堆栈",
        "StackTrace",
        `<StackTrace message="文档未找到" frames={[
  { name: "openDocument", location: "viewer.ts:28" },
  { name: "open", location: "app.ts:12" },
]} />`,
        { keywords: "报错 栈帧 位置 调试" },
      ),
      ai(
        "test-results",
        "测试结果",
        "TestResults",
        `<TestResults title="编辑器" defaultOpen results={[
  { id: "one", name: "创建文档", status: "completed" },
  { id: "save", name: "文档保存", results: [
    { id: "two", name: "自动保存", status: "failed", error: "等待超时" },
  ] },
]} />`,
        { keywords: "用例 失败 通过 耗时 测试套件", hint: "可嵌套多组用例。通过数量按单项用例统计，失败组默认展开。" },
      ),
    ],
  },
  {
    title: "配套组件",
    description: "单独使用消息滚动、折叠过程、附件、代码和追问。",
    items: [
      sample(
        "message-scroller",
        "消息滚动",
        "MessageScroller",
        `<MessageScroller className="h-40">
  {Array.from({ length: 16 }, (_, i) => <p key={i}>消息 {i + 1}</p>)}
</MessageScroller>`,
        {
          keywords: "历史 自动跟随 回到底部 流式",
          hint: "试着向上翻阅，再加载更早的消息。为每条消息指定稳定的 key，插入历史时可以保持阅读位置。",
        },
      ),
      sample("trace", "过程折叠", "Trace", `<Trace title="保存" status="completed">已保存草稿</Trace>`, {
        keywords: "展开 执行 进度 状态",
      }),
      sample("attachment", "附件", "Attachment", `<Attachment name="产品说明.pdf" description="360 KB" />`, {
        keywords: "文件卡片 预览 移除",
      }),
      sample("code-block", "代码块", "CodeBlock", `<CodeBlock language="TypeScript" code="const gap = 16" wrap />`, {
        keywords: "源码 复制 换行",
      }),
      sample(
        "questionnaire",
        "追问卡片",
        "Questionnaire",
        `<div>
  {answer ? <output>已选择{answer === "short" ? "简短" : "详细"}摘要</output> :
    <Questionnaire question="选择摘要长度" value={value}
      options={[{ value: "short", label: "简短" }, { value: "long", label: "详细" }]}
      onValueChange={setValue} onAnswer={setAnswer} />}
</div>`,
        {
          extra: react,
          setup: `const [value, setValue] = useState("");
const [answer, setAnswer] = useState("");`,
          keywords: "单选 问题 回答 补充",
        },
      ),
    ],
  },
];
