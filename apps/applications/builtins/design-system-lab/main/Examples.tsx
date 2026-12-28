import { useState } from "react";
import { Code2, ListChecks, Moon, Plus, Save, Sun, Trash2 } from "lucide-react";
import { AppearanceScope } from "design-system/components/appearance-scope";
import { Button } from "design-system/components/ui/button";
import { ControlPreview, NotebookPreview, PreviewChoices, type NotebookModel } from "design-system/preview";
import type { AppearanceMode } from "design-system/lib/appearance";
import { feedback } from "./catalog";
import { ColorRamp, FeedbackColors } from "./Colors";
import { ShapeGuide, SpacingGuide, TypeGuide } from "./Foundations";
import type { Pair } from "./samples";
import type { resolvePreview } from "./appearance";
import { CopyValue, Ratios, ScenePicker, SectionTitle } from "./ui";

type ExampleProps = { model: NotebookModel; mode: AppearanceMode; pair: Pair };

export function Overview({ model, mode, pair }: ExampleProps) {
  const samples = pair[mode];
  return (
    <>
      <ColorRamp mode={mode} pair={pair} overview key={mode} />
      <FeedbackColors samples={samples} />
      <div className="lab-overview lab-divider">
        <div className="min-w-0">
          <TypeGuide samples={samples} compact />
          <ShapeGuide samples={samples} compact />
          <SpacingGuide samples={samples} compact />
        </div>
        <section className="lab-scenes min-w-0">
          <SectionTitle title="组件预览" page="components">
            <ScenePicker model={model} />
          </SectionTitle>
          <NotebookPreview model={model} />
        </section>
      </div>
    </>
  );
}

export function Compare({
  model,
  mode,
  pair,
  preview,
  hostMode,
}: ExampleProps & {
  preview: ReturnType<typeof resolvePreview>;
  hostMode: AppearanceMode | null;
}) {
  return (
    <div className="lab-page @container/lab">
      <AppearanceScope appearance={preview[mode]} className="bg-transparent">
        <SectionTitle title={hostMode ? "宿主样式" : preview[mode].name}>
          <ScenePicker model={model} />
        </SectionTitle>
        {hostMode && (
          <p className="mb-4 text-caption text-muted-foreground">
            {hostMode === "light" ? "浅色" : "深色"}取自宿主，另一侧按匹配的预设预览。
          </p>
        )}
      </AppearanceScope>
      <div className="grid min-w-0 gap-4 @[680px]/lab:grid-cols-2">
        {(["light", "dark"] as const).map((scheme) => {
          const label = scheme === "light" ? "浅色" : "深色";
          const Icon = scheme === "light" ? Sun : Moon;
          return (
            <AppearanceScope
              key={scheme}
              appearance={preview[scheme]}
              role="region"
              aria-label={label + "预览"}
              className="flex min-w-0 flex-col gap-group rounded-panel border bg-surface p-3 @[920px]/lab:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-label">
                <h3 className="flex items-center gap-2 font-semibold">
                  <Icon className="size-icon" aria-hidden />
                  {label}
                </h3>
                <CopyValue value={pair[scheme].color.primary}>
                  <span className="size-3 rounded-full bg-primary" />
                  {pair[scheme].color.primary}
                </CopyValue>
              </div>
              <div className="flex flex-1 items-center">
                <NotebookPreview model={model} />
              </div>
              <Ratios samples={pair[scheme]} />
            </AppearanceScope>
          );
        })}
      </div>
    </div>
  );
}

const buttonStates = { normal: "默认", hover: "悬停", pressed: "按下", focus: "焦点", disabled: "禁用" };
const buttonExamples = [
  { variant: "default", icon: Plus, label: "新建", status: "success" },
  { variant: "outline", icon: Save, label: "保存草稿", status: "info" },
  { variant: "secondary", icon: ListChecks, label: "检查标题", status: "warning" },
  { variant: "destructive", icon: Trash2, label: "清空", status: "error" },
] as const;

const example = `import { Button } from "design-system/components/ui/button";
import { Input } from "design-system/components/ui/input";
import { Switch } from "design-system/components/ui/switch";

export function NoteFields({ onSave }: { onSave: () => void }) {
  return (
    <div className="grid gap-group rounded-panel bg-card p-inset">
      <label className="grid gap-2 text-label">
        标题
        <Input placeholder="输入笔记标题" />
      </label>
      <label className="flex items-center gap-2 text-label">
        <Switch /> 加入收藏
      </label>
      <Button type="button" onClick={onSave}>保存笔记</Button>
    </div>
  );
}`;

export function Components({ model }: { model: NotebookModel }) {
  const [state, setState] = useState<keyof typeof buttonStates>("normal");
  const [status, setStatus] = useState<(typeof feedback)[number]["key"]>("success");
  const current = feedback.find((item) => item.key === status) ?? feedback[0];
  const disabled = state === "disabled";
  return (
    <>
      <SectionTitle title="按钮">
        <PreviewChoices label="按钮状态" options={buttonStates} value={state} onChange={setState} />
      </SectionTitle>
      <div className="lab-buttons lab-sample grid grid-cols-2 gap-4 @[580px]/lab:grid-cols-4" data-state={state}>
        {buttonExamples.map(({ variant, icon: Icon, label, status }) => (
          <div key={variant} className="grid min-w-0 justify-items-center gap-2.5">
            <Button
              className="min-w-24 @[460px]/lab:min-w-28"
              disabled={disabled}
              variant={variant}
              onClick={() => setStatus(status)}
            >
              <Icon aria-hidden />
              {label}
            </Button>
            <code>{variant}</code>
          </div>
        ))}
      </div>
      <div className="lab-divider lab-overview">
        <section className="min-w-0">
          <SectionTitle title="状态反馈">
            <span>点击按钮切换反馈</span>
          </SectionTitle>
          <div className="grid gap-3">
            {feedback.map(({ key, label, message, icon: Icon }) => (
              <button
                type="button"
                key={key}
                aria-pressed={status === key}
                onClick={() => setStatus(key)}
                className="app-control-focus app-touch-target flex flex-wrap items-center gap-x-2 gap-y-1 rounded-control border p-3 text-left text-label"
                style={{
                  backgroundColor: status === key ? `var(--${key}-subtle)` : "var(--card)",
                  borderColor: status === key ? `var(--${key}-border)` : "var(--border)",
                }}
              >
                <span className="inline-flex items-center gap-2 font-medium" style={{ color: `var(--${key})` }}>
                  <Icon aria-hidden className="size-icon" />
                  {label}
                </span>
                <span>{message}</span>
              </button>
            ))}
          </div>
          <div className="mt-4 grid gap-2.5" role="status">
            <span className="sr-only">
              {current.label}，{current.message}
            </span>
            {(["", "-subtle", "-border"] as const).map((suffix) => {
              const token = `--${status}${suffix}`;
              return (
                <CopyValue key={suffix} value={token}>
                  <span
                    className="size-4 shrink-0 rounded-[4px] border border-foreground/10"
                    style={{ backgroundColor: `var(${token})` }}
                  />
                  {token}
                </CopyValue>
              );
            })}
          </div>
        </section>
        <section className="min-w-0">
          <SectionTitle title="表单与浮层">
            <span>选择器 · 菜单 · 对话框</span>
          </SectionTitle>
          <ControlPreview model={model} />
        </section>
      </div>
      <details className="lab-divider">
        <summary className="app-control-focus w-fit cursor-pointer text-label font-medium">
          <Code2 className="mx-2 inline size-icon" aria-hidden />
          查看组件用法
        </summary>
        <div className="lab-sample mt-3">
          <CopyValue value={example} label="复制组件示例" className="mb-3 text-primary">
            复制组件示例
          </CopyValue>
          <pre tabIndex={0} className="app-control-focus overflow-auto text-caption">
            {example}
          </pre>
        </div>
      </details>
    </>
  );
}
