import { useState } from "react";
import { BookCheck, Plus } from "lucide-react";
import { Alert, AlertDescription } from "design-system/components/ui/alert";
import { Button } from "design-system/components/ui/button";
import { PreviewChoices } from "design-system/preview";
import {
  EmptyState,
  FilterBar,
  initialFilters,
  LoadingButton,
  scopes,
  SearchInput,
  SegmentedControl,
  SettingsRow,
  type Scope,
} from "./Controls";
import { FormDialog, useSimulatedSave } from "./LibraryScene";
import type { Study } from "./catalog";

type DemoProps = { compact: boolean };

function SearchDemo({ compact }: DemoProps) {
  const [query, setQuery] = useState("");
  return (
    <div className="grid w-full max-w-72 gap-3">
      <SearchInput value={query} onChange={setQuery} />
      {!compact && (
        <p className="text-caption text-muted-foreground" role="status">
          {query ? "按 Esc 或点击右侧按钮清空" : "试着输入“设计”"}
        </p>
      )}
    </div>
  );
}

function ScopeDemo() {
  const [scope, setScope] = useState<Scope>("all");
  return <SegmentedControl label="知识库范围" options={scopes} value={scope} onChange={setScope} />;
}

function FilterDemo() {
  const [filters, setFilters] = useState(initialFilters);
  return (
    <div className="proposal-bar">
      <FilterBar value={filters} onChange={setFilters} />
    </div>
  );
}

function SegmentDemo({ compact }: DemoProps) {
  const [selected, setSelected] = useState<"all" | "read" | "later">("all");
  if (compact) return <ScopeDemo />;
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

function EmptyDemo({ compact }: DemoProps) {
  const [kind, setKind] = useState<"first" | "filtered" | "error">("first");
  const [recovered, setRecovered] = useState("");
  const [open, setOpen] = useState(false);
  if (compact) {
    return recovered ? (
      <Button variant="link" onClick={() => setRecovered("")}>
        <BookCheck aria-hidden /> 已恢复全部结果
      </Button>
    ) : (
      <EmptyState compact kind="filtered" onAction={() => setRecovered("已恢复全部结果")} />
    );
  }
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

function SaveDemo({ compact }: DemoProps) {
  const [fail, setFail] = useState(false);
  const [result, setResult] = useState<"idle" | "error" | "success">("idle");
  const { pending, save } = useSimulatedSave();
  return (
    <div className="grid w-full max-w-80 gap-4">
      {!compact && (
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
      )}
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
      {!compact && (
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
      )}
    </div>
  );
}

function FormDemo({ compact }: DemoProps) {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState("");
  return (
    <div className="grid min-w-0 justify-items-center gap-1 text-center">
      <Button onClick={() => setOpen(true)}>
        <Plus aria-hidden />
        新建知识库
      </Button>
      {(!compact || created) && (
        <p role="status" className="text-caption wrap-anywhere text-muted-foreground">
          {created ? "已创建「" + created + "」" : "试试留空，或输入已有名称“山野手记”"}
        </p>
      )}
      <FormDialog open={open} onClose={() => setOpen(false)} onCreate={(item) => setCreated(item.name)} />
    </div>
  );
}

function SettingsDemo({ compact }: DemoProps) {
  const [sync, setSync] = useState(true);
  const [attachments, setAttachments] = useState(false);
  return (
    <div className={compact ? "w-full max-w-80" : "w-full max-w-lg divide-y"}>
      <SettingsRow title="自动同步" description="保存时同步笔记内容" checked={sync} onChange={setSync} />
      {!compact && (
        <SettingsRow
          title="同步附件"
          description={sync ? "包含图片与文档，可能增加传输流量" : "开启自动同步后可用"}
          checked={sync && attachments}
          disabled={!sync}
          onChange={setAttachments}
        />
      )}
    </div>
  );
}

const demos = {
  "search-input": SearchDemo,
  "segmented-control": SegmentDemo,
  "filter-bar": FilterDemo,
  "empty-state": EmptyDemo,
  "loading-button": SaveDemo,
  "form-dialog": FormDemo,
  "settings-row": SettingsDemo,
} satisfies Record<Study["id"], React.ComponentType<DemoProps>>;

export function StudyDemo({ id, compact }: DemoProps & { id: Study["id"] }) {
  const Demo = demos[id];
  return <Demo compact={compact} />;
}
