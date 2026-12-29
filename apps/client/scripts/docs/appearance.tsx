import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Check, Moon, RotateCcw, Sun, SwatchBook } from "lucide-react";
import { AppearanceScope } from "design-system/components/appearance-scope";
import { PageHeader } from "design-system/components/page-header";
import { SegmentedControl } from "design-system/components/segmented-control";
import { Button } from "design-system/components/ui/button";
import {
  contrastRatio,
  defaultAppearance,
  resolveAppearance,
  type ResolvedAppearance,
} from "design-system/lib/appearance";
import { cn } from "design-system/lib/utils";
import {
  AppearanceAdjustments,
  ControlPreview,
  NotebookPreview,
  useNotebookPreview,
  type NotebookModel,
  type NotebookScene,
} from "design-system/preview";
import "../../src/App.css";

function Comparison({
  appearance,
  model,
  controls,
}: {
  appearance: ResolvedAppearance;
  model: NotebookModel;
  controls: boolean;
}) {
  const { tokens, mode, values } = appearance;
  const primary = tokens["--primary"];
  const contrast = contrastRatio(primary, tokens["--primary-foreground"]);
  const Icon = mode === "dark" ? Moon : Sun;
  const label = mode === "dark" ? "深色" : "浅色";
  return (
    <AppearanceScope
      appearance={appearance}
      role="region"
      aria-label={label + "预览"}
      className="flex min-w-0 flex-col gap-group rounded-panel border border-border bg-surface p-3 min-[1200px]:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-label">
        <h2 className="flex items-center gap-2 font-semibold">
          <Icon className="size-4" aria-hidden />
          {label}
        </h2>
        <span className="flex items-center gap-2 font-mono text-caption text-muted-foreground uppercase">
          <span className="size-3 rounded-full bg-primary" />
          {primary}
        </span>
      </div>
      <div className="flex flex-1 items-center">
        {controls ? <ControlPreview model={model} /> : <NotebookPreview model={model} />}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-caption text-muted-foreground tabular-nums">
        <span>按钮文字对比度 {contrast.toFixed(2)} ∶ 1</span>
        <span className="inline-flex items-center gap-1.5 text-accent-foreground">
          <Check className="size-3.5" aria-hidden />
          {primary === values[mode] ? "符合标准" : "已校正主色"}
        </span>
      </div>
    </AppearanceScope>
  );
}

function AppearancePage() {
  const [dark, setDark] = useState(false);
  const [settings, setSettings] = useState(defaultAppearance);
  const [controls, setControls] = useState(false);
  const model = useNotebookPreview();
  return (
    <main className={cn("min-h-dvh bg-background text-foreground", dark && "dark")}>
      <div className="mx-auto max-w-[1440px]">
        <PageHeader
          title="外观预览"
          titleAs="h1"
          description="仅在当前页面生效，刷新后还原。"
          icon={<SwatchBook />}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDark(!dark)}>
                {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
                {dark ? "浅色宿主" : "深色宿主"}
              </Button>
              <Button variant="outline" onClick={() => setSettings(defaultAppearance)}>
                <RotateCcw aria-hidden />
                恢复默认
              </Button>
            </>
          }
        />
        <div className="grid items-start gap-5 p-3 sm:p-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
          <AppearanceAdjustments settings={settings} onChange={setSettings} />
          <section className="grid min-w-0 gap-4" aria-label="实时预览">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-semibold">明暗对照</h2>
              <SegmentedControl<NotebookScene | "controls">
                size="sm"
                label="预览场景"
                options={{ form: "新建笔记", library: "知识库", chat: "对话", controls: "基础组件" }}
                value={controls ? "controls" : model.scene}
                onChange={(scene) => {
                  setControls(scene === "controls");
                  if (scene !== "controls") model.showScene(scene);
                }}
              />
            </div>
            <div className="grid min-w-0 gap-4 min-[700px]:grid-cols-2">
              {(["light", "dark"] as const).map((scheme) => (
                <Comparison
                  key={scheme}
                  appearance={resolveAppearance({ ...settings, scheme })}
                  model={model}
                  controls={controls}
                />
              ))}
            </div>
            <p className="text-caption text-muted-foreground">
              两侧共用同一份示例数据。笔记只保留到本次预览结束，对话使用本地示例回答。
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}

const root = createRoot(document.getElementById("root")!);
root.render(<AppearancePage />);
if (import.meta.hot) import.meta.hot.dispose(() => root.unmount());
