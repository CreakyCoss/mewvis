import type { ReactNode } from "react";
import { ArrowUpRight, RotateCcw } from "lucide-react";
import { CopyValue } from "./ui";

export function PageTitle({ title, name, children }: { title: string; name?: string; children?: ReactNode }) {
  return (
    <div className="lab-title">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1>{title}</h1>
        {name && <code>{name}</code>}
      </div>
      {children}
    </div>
  );
}

export function GalleryTile({
  id,
  title,
  name,
  scene,
  open,
  children,
}: {
  id: string;
  title: string;
  name?: string;
  scene?: string;
  open: () => void;
  children: ReactNode;
}) {
  return (
    <article className="library-example" data-component={name ? id : undefined} aria-label={title}>
      <div className="library-stage" inert>
        {children}
      </div>
      <button
        type="button"
        className="app-control-focus library-open"
        data-open={id}
        aria-label={"查看" + title + "详情"}
        onClick={open}
      >
        <span className="font-semibold">{title}</span>
        {name && <code>{name}</code>}
        {scene && <span className="text-caption text-muted-foreground">{scene}</span>}
        <ArrowUpRight aria-hidden className="ml-auto size-icon shrink-0" />
      </button>
    </article>
  );
}

export function ResetExample({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="app-control-focus library-action"
      title="重置示例"
      aria-label={label}
      onClick={onClick}
    >
      <RotateCcw aria-hidden />
    </button>
  );
}

export type View = "preview" | "inspect" | "code";
const views = { preview: "预览", inspect: "拆解", code: "代码" };

export function ViewPicker({ view, title, onChange }: { view: View; title?: string; onChange: (view: View) => void }) {
  const options: View[] = title ? ["preview", "code"] : ["preview", "inspect", "code"];
  return (
    <div className="library-tabs" role="group" aria-label={title ? "示例视图" : "范例视图"}>
      {options.map((key) => (
        <button
          type="button"
          className="app-control-focus"
          key={key}
          aria-pressed={view === key}
          aria-label={title ? (key === "code" ? "查看" + title + "代码" : "预览" + title) : undefined}
          onClick={() => onChange(key)}
        >
          {views[key]}
        </button>
      ))}
    </div>
  );
}

export function CodeSample({ title, description, code }: { title: string; description: string; code: string }) {
  return (
    <div className="library-source">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-caption text-muted-foreground">TSX · {description}</span>
        <CopyValue value={code} label={"复制" + title + "代码"} className="app-touch-target px-1 text-primary">
          复制
        </CopyValue>
      </div>
      <pre aria-label={title + "用法"} tabIndex={0} className="app-control-focus library-code">
        <code>{code}</code>
      </pre>
    </div>
  );
}
