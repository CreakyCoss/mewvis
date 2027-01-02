import { useEffect, useState } from "react";
import { BookCheck, BookOpen, Check, Inbox, Plus, SearchX } from "lucide-react";
import { toast } from "sonner";
import { SegmentedControl } from "design-system/components/segmented-control";
import { Alert, AlertDescription, AlertTitle } from "design-system/components/ui/alert";
import { Button } from "design-system/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "design-system/components/ui/empty";
import { Progress } from "design-system/components/ui/progress";
import { Skeleton } from "design-system/components/ui/skeleton";
import { Spinner } from "design-system/components/ui/spinner";
import { feedback } from "../catalog";
import { CopyValue } from "../ui";
import { LibraryDialog } from "../patterns/LibraryFields";
import { LibraryState } from "../patterns/LibraryParts";
import { examples } from "../patterns/libraries";

const statusLabels = { success: "成功", info: "提示", warning: "警告", error: "错误" };

function Alerts() {
  const [status, setStatus] = useState<keyof typeof statusLabels>("success");
  const { label, message, icon: Icon } = feedback.find((item) => item.key === status)!;
  return (
    <div className="grid w-full gap-3">
      <SegmentedControl size="sm" label="状态反馈" options={statusLabels} value={status} onChange={setStatus} />
      <Alert variant={status}>
        <Icon aria-hidden />
        <AlertTitle>{label}</AlertTitle>
        <AlertDescription>{message}</AlertDescription>
      </Alert>
      <div className="flex flex-wrap gap-x-2 gap-y-1">
        {["", "-subtle", "-border"].map((suffix) => {
          const token = "--" + status + suffix;
          return (
            <CopyValue key={suffix} value={token}>
              <span
                className="size-3 rounded-[3px] border border-foreground/10"
                style={{ backgroundColor: "var(" + token + ")" }}
              />
              {token}
            </CopyValue>
          );
        })}
      </div>
    </div>
  );
}

function ImportProgress() {
  const [value, setValue] = useState(60);
  return (
    <div className="grid w-full gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-label tabular-nums">导入进度 {value}%</span>
        <Button size="sm" variant="ghost" onClick={() => setValue(value === 100 ? 0 : value + 20)}>
          {value === 100 ? "重新开始" : "+20%"}
        </Button>
      </div>
      <Progress value={value} aria-label="导入进度" />
    </div>
  );
}

function Loading() {
  const [pending, setPending] = useState(true);
  return (
    <div className="grid w-full justify-items-center gap-3">
      {pending ? (
        <div className="flex w-full items-center gap-3" role="status" aria-label="正在加载笔记">
          <Skeleton className="size-10 shrink-0 rounded-full bg-border/70" />
          <div className="grid grow gap-2">
            <Skeleton className="h-3 w-full bg-border/70" />
            <Skeleton className="h-3 w-2/3 bg-border/70" />
          </div>
        </div>
      ) : (
        <div className="flex w-full items-center gap-3">
          <span className="grid size-10 place-items-center rounded-full bg-primary-subtle text-primary">
            <BookOpen aria-hidden className="size-icon" />
          </span>
          <div className="grid text-label">
            湖畔手记<span className="text-caption text-muted-foreground">今天更新</span>
          </div>
        </div>
      )}
      <Button size="sm" variant="outline" onClick={() => setPending(!pending)}>
        {pending ? "显示内容" : "显示骨架"}
      </Button>
    </div>
  );
}

export function EmptyDemo({ compact = false }) {
  const [kind, setKind] = useState<"empty" | "filtered" | "error" | "denied">("empty");
  const [recovered, setRecovered] = useState("");
  const [open, setOpen] = useState(false);
  if (compact) {
    return recovered ? (
      <Button variant="link" onClick={() => setRecovered("")}>
        <BookCheck aria-hidden /> 已恢复全部结果
      </Button>
    ) : (
      <Empty
        title="没有匹配的知识库"
        icon={<SearchX />}
        className="gap-1 py-0"
        action={
          <Button variant="link" size="sm" onClick={() => setRecovered("已恢复全部结果")}>
            清除筛选
          </Button>
        }
      />
    );
  }
  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-5">
      <section className="grid min-w-0 grid-cols-1 gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-body font-semibold">快捷用法</h2>
          <SegmentedControl
            size="sm"
            label="空状态场景"
            options={{ empty: "首次使用", filtered: "无匹配", error: "加载失败", denied: "无权限" }}
            value={kind}
            onChange={(next) => {
              setKind(next);
              setRecovered("");
            }}
          />
        </div>
        {recovered ? (
          <Empty
            title={recovered}
            icon={<BookCheck className="text-success" />}
            action={
              <Button variant="outline" onClick={() => setRecovered("")}>
                返回空状态
              </Button>
            }
          />
        ) : (
          <LibraryState
            kind={kind}
            onAction={() => {
              if (kind === "empty") setOpen(true);
              else setRecovered(kind === "filtered" ? "筛选已清除" : "已重新加载 " + examples.length + " 个知识库");
            }}
          />
        )}
      </section>
      <section className="grid min-w-0 grid-cols-1 gap-3 border-t pt-5">
        <h2 className="text-body font-semibold">自定义布局</h2>
        <NoNotes />
      </section>
      {open && (
        <LibraryDialog
          items={examples}
          onClose={() => setOpen(false)}
          onSave={(item) => {
            setRecovered("已创建「" + item.name + "」");
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

function NoNotes() {
  const [message, setMessage] = useState("");
  return message ? (
    <div className="grid justify-items-center gap-2 py-8 text-label">
      <Check aria-hidden className="text-success" />
      <p role="status">{message}</p>
      <Button variant="outline" size="sm" onClick={() => setMessage("")}>
        清除示例
      </Button>
    </div>
  ) : (
    <Empty className="gap-3 px-3 py-6">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Inbox aria-hidden />
        </EmptyMedia>
        <EmptyTitle>还没有笔记</EmptyTitle>
        <EmptyDescription>添加一篇笔记，记录你的灵感。</EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row flex-wrap justify-center gap-2">
        <Button size="sm" onClick={() => setMessage("已新建空白笔记")}>
          <Plus aria-hidden />
          新建笔记
        </Button>
        <Button size="sm" variant="outline" onClick={() => setMessage("已添加示例笔记")}>
          载入示例
        </Button>
      </EmptyContent>
    </Empty>
  );
}

function Notifications() {
  const id = "lab-toast";
  useEffect(
    () => () => {
      toast.dismiss(id);
    },
    [],
  );
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <Button variant="outline" onClick={() => toast.success("笔记已保存", { id })}>
        保存成功
      </Button>
      <Button variant="outline" onClick={() => toast.error("保存失败，请重试", { id })}>
        保存失败
      </Button>
    </div>
  );
}

export const feedbackSamples = {
  alert: <Alerts />,
  progress: <ImportProgress />,
  spinner: (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <Spinner className="size-6 text-primary" aria-label="正在加载" />
      <Button loading>正在保存</Button>
    </div>
  ),
  skeleton: <Loading />,
  empty: <EmptyDemo />,
  sonner: <Notifications />,
};
