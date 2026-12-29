import { useState } from "react";
import { AlignLeft, Bold, Italic, Star, Trash2 } from "lucide-react";
import { ActionMenu } from "design-system/components/action-menu";
import { ErrorBoundary, ErrorFallback } from "design-system/components/error-boundary";
import { InlineEdit } from "design-system/components/inline-edit";
import { Stack } from "design-system/components/layout/stack";
import { Toolbar } from "design-system/components/layout/toolbar";
import { LoadingOverlay } from "design-system/components/loading-overlay";
import { Button } from "design-system/components/ui/button";
import { Input } from "design-system/components/ui/input";
import { cn } from "design-system/lib/utils";

function ToolsExample() {
  const [bold, setBold] = useState(false);
  const [italic, setItalic] = useState(false);
  const [left, setLeft] = useState(false);
  return (
    <div className="w-full overflow-hidden rounded-panel border bg-card">
      <Toolbar
        label="排版"
        className="border-b p-1"
        actions={[
          { id: "bold", label: "粗体", icon: <Bold />, pressed: bold, onSelect: () => setBold(!bold) },
          { id: "italic", label: "斜体", icon: <Italic />, pressed: italic, onSelect: () => setItalic(!italic) },
          { id: "align", label: "左对齐", icon: <AlignLeft />, pressed: left, onSelect: () => setLeft(!left) },
        ]}
        more={[
          {
            id: "clear",
            label: "清除格式",
            onSelect: () => {
              setBold(false);
              setItalic(false);
              setLeft(false);
            },
          },
        ]}
      />
      <p className={cn("p-4 text-label", bold && "font-bold", italic && "italic", !left && "text-center")}>
        团队设计手册
      </p>
    </div>
  );
}

function RowMenu() {
  const [starred, setStarred] = useState(false);
  const [removed, setRemoved] = useState(false);
  return removed ? (
    <Button variant="link" onClick={() => setRemoved(false)}>
      撤销移除
    </Button>
  ) : (
    <Stack direction="row" className="w-full rounded-control border bg-card px-3 py-1 text-label" justify="between">
      <span className="flex min-w-0 items-center gap-2">
        {starred && <Star aria-label="已收藏" className="size-icon fill-primary text-primary" />}设计文档
      </span>
      <ActionMenu
        label="文档操作"
        actions={[
          { id: "star", label: starred ? "取消收藏" : "收藏", icon: <Star />, onSelect: () => setStarred(!starred) },
          { id: "remove", label: "从列表移除", destructive: true, icon: <Trash2 />, onSelect: () => setRemoved(true) },
        ]}
      />
    </Stack>
  );
}

function EditExample() {
  const [name, setName] = useState("项目手册");
  return (
    <InlineEdit
      label="名称"
      value={name}
      onSave={setName}
      maxLength={40}
      validate={(next) => (next ? undefined : "请填写名称")}
    />
  );
}

function LoadingExample() {
  const [loading, setLoading] = useState(true);
  return (
    <Stack align="center" className="w-full">
      <LoadingOverlay loading={loading} label="正在同步" className="w-full rounded-panel border bg-card px-3 py-5">
        <Input aria-label="同步草稿" defaultValue="团队手册" />
      </LoadingOverlay>
      <Button variant="outline" size="sm" onClick={() => setLoading(!loading)}>
        {loading ? "完成同步" : "模拟同步"}
      </Button>
    </Stack>
  );
}

function BoundaryExample() {
  const [preview, setPreview] = useState(true);
  return (
    <ErrorBoundary>
      {preview ? (
        <ErrorFallback retry={() => setPreview(false)} />
      ) : (
        <Stack align="center">
          <span role="status" className="text-label">
            文档已恢复
          </span>
          <Button size="sm" variant="outline" onClick={() => setPreview(true)}>
            查看错误提示
          </Button>
        </Stack>
      )}
    </ErrorBoundary>
  );
}

export const desktopSamples = {
  "action-menu": <RowMenu />,
  "inline-edit": <EditExample />,
  toolbar: <ToolsExample />,
  "loading-overlay": <LoadingExample />,
  "error-boundary": <BoundaryExample />,
};
