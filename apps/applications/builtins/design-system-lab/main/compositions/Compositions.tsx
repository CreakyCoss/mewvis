import { useState } from "react";
import {
  AppWindow,
  BookCheck,
  PencilRuler,
  Columns2,
  Inbox,
  LayoutDashboard,
  ListFilter,
  LoaderCircle,
  RotateCcw,
  Search,
  Settings2,
} from "lucide-react";
import { Alert, AlertDescription } from "design-system/components/ui/alert";
import { Button } from "design-system/components/ui/button";
import { NativeSelect, NativeSelectOption } from "design-system/components/ui/native-select";
import { PreviewChoices } from "design-system/preview";
import { EmptyState, LoadingButton, SearchInput, SegmentedControl, SettingsRow } from "./Controls";
import { FormDialog, LibraryScene, useSimulatedSave } from "./LibraryScene";

function SearchDemo() {
  const [query, setQuery] = useState("");
  return (
    <div className="grid w-full max-w-96 gap-3">
      <SearchInput value={query} onChange={setQuery} />
      <p className="text-caption text-muted-foreground" role="status">
        {query ? "按 Esc 或点击右侧按钮清空" : "试着输入“设计”"}
      </p>
    </div>
  );
}

function SegmentDemo() {
  const [selected, setSelected] = useState<"all" | "read" | "later">("all");
  const counts = { all: 18, read: 6, later: 12 };
  return (
    <div className="grid w-full max-w-80 justify-items-center gap-3">
      <SegmentedControl
        label="阅读状态"
        options={{ all: "全部", read: "已读", later: "未读" }}
        value={selected}
        onChange={setSelected}
      />
      <output className="text-caption text-muted-foreground">当前显示 {counts[selected]} 篇笔记</output>
    </div>
  );
}

function EmptyDemo() {
  const [kind, setKind] = useState<"first" | "filtered" | "error">("first");
  const [recovered, setRecovered] = useState("");
  const [open, setOpen] = useState(false);
  return (
    <div className="grid justify-items-center gap-4">
      <PreviewChoices
        label="空状态场景"
        options={{ first: "首次使用", filtered: "无匹配", error: "加载失败" }}
        value={kind}
        onChange={(next) => {
          setKind(next);
          setRecovered("");
        }}
      />
      {recovered ? (
        <div className="grid justify-items-center gap-3 py-8 text-label">
          <BookCheck aria-hidden className="text-success" />
          <p role="status" className="text-center wrap-anywhere">
            {recovered}
          </p>
          <Button variant="outline" onClick={() => setRecovered("")}>
            返回空状态
          </Button>
        </div>
      ) : (
        <EmptyState
          kind={kind}
          onAction={() => {
            if (kind === "first") setOpen(true);
            else setRecovered(kind === "filtered" ? "筛选已清除，显示全部 4 个知识库" : "已重新加载 4 个知识库");
          }}
        />
      )}
      <FormDialog
        open={open}
        onClose={() => setOpen(false)}
        onCreate={(item) => setRecovered("已创建「" + item.name + "」")}
      />
    </div>
  );
}

function SaveDemo() {
  const [fail, setFail] = useState(false);
  const [result, setResult] = useState<"idle" | "error" | "success">("idle");
  const { pending, save } = useSimulatedSave();
  return (
    <div className="grid w-full max-w-80 gap-4">
      <SettingsRow
        title="模拟保存失败"
        description="只影响下一次保存，失败后可重试。"
        checked={fail}
        disabled={pending}
        onChange={(value) => {
          setFail(value);
          setResult("idle");
        }}
      />
      <div className="justify-self-center">
        <LoadingButton
          pending={pending}
          done={result === "success"}
          idleLabel={result === "success" ? "已保存" : result === "error" ? "重试" : "保存更改"}
          pendingLabel="保存中"
          onClick={() => {
            setResult("idle");
            save(() => {
              setResult(fail ? "error" : "success");
              setFail(false);
            });
          }}
        />
      </div>
      <div className="min-h-12">
        {result === "error" && (
          <Alert variant="error">
            <AlertDescription>保存失败，草稿已保留。</AlertDescription>
          </Alert>
        )}
        <p role="status" className="text-center text-caption text-muted-foreground">
          {pending ? "正在保存，请稍候" : result === "success" ? "更改已保存" : null}
        </p>
      </div>
    </div>
  );
}

function FormDemo() {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState("");
  return (
    <div className="grid min-w-0 justify-items-center gap-3 text-center">
      <Button onClick={() => setOpen(true)}>新建知识库</Button>
      <p role="status" className="text-caption wrap-anywhere text-muted-foreground">
        {created ? "已创建「" + created + "」" : "试试留空，或输入已有名称“山野手记”"}
      </p>
      <FormDialog open={open} onClose={() => setOpen(false)} onCreate={(item) => setCreated(item.name)} />
    </div>
  );
}

function SettingsDemo() {
  const [sync, setSync] = useState(true);
  const [attachments, setAttachments] = useState(false);
  return (
    <div className="w-full max-w-lg divide-y">
      <SettingsRow title="自动同步" description="保存时同步笔记内容" checked={sync} onChange={setSync} />
      <SettingsRow
        title="同步附件"
        description={sync ? "包含图片与文档，可能增加传输流量" : "开启自动同步后可用"}
        checked={sync && attachments}
        disabled={!sync}
        onChange={setAttachments}
      />
    </div>
  );
}

const studies = [
  {
    title: "联动预览",
    name: "知识库管理",
    icon: LayoutDashboard,
    view: <LibraryScene />,
    hint: "试试搜索、筛选和收藏，再新建一个知识库。七个组合组件共用这份示例数据。",
  },
  {
    title: "搜索框",
    name: "SearchInput",
    icon: Search,
    view: <SearchDemo />,
    hint: "输入后显示清除按钮。清空时保留输入焦点，方便继续查找。",
  },
  {
    title: "分段选择",
    name: "SegmentedControl",
    icon: Columns2,
    view: <SegmentDemo />,
    hint: "在少量互斥选项之间切换。用方向键选择，当前选项始终可见。",
  },
  {
    title: "筛选栏",
    name: "FilterBar",
    icon: ListFilter,
    view: <LibraryScene filtersOnly />,
    hint: "关键词与范围直接可见，低频条件收进筛选菜单。条件变化时同步更新结果数。",
  },
  {
    title: "空状态",
    name: "EmptyState",
    icon: Inbox,
    view: <EmptyDemo />,
    hint: "区分首次使用、没有匹配项和加载失败。每种情况只给出最直接的下一步。",
  },
  {
    title: "加载按钮",
    name: "LoadingButton",
    icon: LoaderCircle,
    view: <SaveDemo />,
    hint: "提交时保持按钮宽度并阻止重复操作，失败后保留草稿并提供重试。",
  },
  {
    title: "表单弹窗",
    name: "FormDialog",
    icon: AppWindow,
    view: <FormDemo />,
    hint: "标题和操作栏保持可见。字段错误在输入框下方提示，提交期间锁定关闭操作。",
  },
  {
    title: "设置项",
    name: "SettingsRow",
    icon: Settings2,
    view: <SettingsDemo />,
    hint: "标题和说明在左侧，控件沿右边缘对齐。关联设置不可用时，说明恢复条件。",
  },
] as const;

export function Compositions() {
  const [selected, setSelected] = useState(0);
  const [version, setVersion] = useState(0);
  const study = studies[selected] ?? studies[0];
  return (
    <div className="proposals">
      <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-caption text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 rounded-tag bg-primary-subtle px-2 py-1 font-medium text-primary">
          <PencilRuler aria-hidden className="size-icon-sm" />
          交互草案
        </span>
        <span>仅使用示例数据，切换示例后重置。</span>
      </div>
      <div className="proposal-workspace">
        <div className="proposal-picker" role="group" aria-label="选择组合组件">
          {studies.map(({ title, icon: Icon }, index) => (
            <button
              type="button"
              key={title}
              className="app-control-focus app-touch-target"
              onClick={() => setSelected(index)}
              aria-pressed={selected === index}
            >
              <Icon aria-hidden className="size-icon" />
              {title}
            </button>
          ))}
        </div>
        <div className="proposal-picker-mobile">
          <NativeSelect
            className="w-full"
            aria-label="选择组合组件"
            value={selected}
            onChange={(e) => setSelected(Number(e.target.value))}
          >
            {studies.map(({ title }, index) => (
              <NativeSelectOption key={title} value={index}>
                {title}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <section className="min-w-0" aria-label={study.title} data-study={study.name}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <h2 className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-body font-semibold">
              {selected === 0 ? study.name : study.title}
              {selected !== 0 && (
                <code className="text-caption font-normal break-all text-muted-foreground">{study.name}</code>
              )}
            </h2>
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={() => setVersion((value) => value + 1)}
            >
              <RotateCcw aria-hidden />
              重置示例
            </Button>
          </div>
          <p className="mb-4 text-label text-muted-foreground">{study.hint}</p>
          <div key={study.name + version} className="proposal-stage">
            {study.view}
          </div>
        </section>
      </div>
    </div>
  );
}
