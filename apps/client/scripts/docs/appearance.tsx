import { useId, useState } from "react";
import { createRoot } from "react-dom/client";
import { Check, ChevronDown, Moon, RotateCcw, Sun, SwatchBook } from "lucide-react";
import { AppearanceScope } from "design-system/components/appearance-scope";
import { PageHeader } from "design-system/components/page-header";
import { Button } from "design-system/components/ui/button";
import {
  appearanceLimits,
  appearancePresets,
  contrastRatio,
  defaultAppearance,
  normalizeAppearance,
  resolveAppearance,
  type AppearanceSettings,
  type AppearanceValues,
  type ResolvedAppearance,
} from "design-system/lib/appearance";
import { cn } from "design-system/lib/utils";
import {
  ControlPreview,
  NotebookPreview,
  useNotebookPreview,
  type NotebookModel,
  type NotebookScene,
} from "design-system/preview";
import "../../src/App.css";

function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="flex min-w-0 flex-wrap gap-0.5 rounded-lg bg-muted p-1">
      {(Object.keys(options) as T[]).map((key) => (
        <label
          key={key}
          className="relative flex min-h-7 flex-1 cursor-pointer items-center justify-center rounded-md px-2 text-[13px] font-medium whitespace-nowrap text-muted-foreground hover:text-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-xs has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring pointer-coarse:min-h-11"
        >
          <input type="radio" className="sr-only" name={name} checked={value === key} onChange={() => onChange(key)} />
          {options[key]}
        </label>
      ))}
    </div>
  );
}

function AccentField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  const [editing, setEditing] = useState<string | null>(null);
  const valid = (text: string) => /^#?[\da-f]{6}$/i.test(text);
  const invalid = editing !== null && !valid(editing);
  return (
    <div className="grid min-w-0 grid-cols-1 gap-2">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <div
        className={cn(
          "app-field-focus relative flex h-control items-center rounded-control border pointer-coarse:h-11",
          invalid ? "border-error" : "border-input",
        )}
      >
        <span
          className="mx-2 size-4 shrink-0 rounded-[4px] border border-foreground/10 pointer-coarse:mx-3.5"
          style={{ background: value }}
        />
        <input
          aria-label={"选取" + label}
          type="color"
          className="absolute inset-y-0 left-0 h-full w-8 cursor-pointer opacity-0 pointer-coarse:w-11"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <input
          id={id}
          value={editing ?? value.toUpperCase()}
          className="h-full w-0 min-w-0 flex-1 font-mono text-caption uppercase outline-none"
          size={7}
          autoComplete="off"
          spellCheck={false}
          maxLength={7}
          aria-invalid={invalid}
          aria-describedby={invalid ? id + "-error" : undefined}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            const text = event.target.value;
            setEditing(text);
            if (valid(text)) onChange(text.startsWith("#") ? text : "#" + text);
          }}
          onBlur={() => setEditing(null)}
          onKeyDown={(event) => {
            if (event.key === "Escape" || event.key === "Enter") event.currentTarget.blur();
          }}
        />
      </div>
      {invalid && (
        <span id={id + "-error"} className="text-caption text-error">
          请输入 6 位色值
        </span>
      )}
    </div>
  );
}

function Adjustments({
  settings,
  onChange,
}: {
  settings: AppearanceSettings;
  onChange: (settings: AppearanceSettings) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { values, name } = resolveAppearance(settings);
  function change(patch: Partial<AppearanceValues>) {
    onChange(normalizeAppearance({ ...settings, overrides: { ...settings.overrides, ...patch } }));
  }

  return (
    <aside className="app-panel grid content-start gap-5 rounded-panel p-3 text-label lg:p-inset" aria-label="样式参数">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">样式预设</h2>
          <span className="hidden text-caption text-muted-foreground lg:block">{name}</span>
          <Button
            variant="ghost"
            size="sm"
            className="lg:hidden"
            aria-expanded={expanded}
            aria-controls="custom-values"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "收起参数" : "调整参数"}
            <ChevronDown aria-hidden className={expanded ? "rotate-180" : undefined} />
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
          {(Object.keys(appearancePresets) as AppearanceSettings["preset"][]).map((key) => {
            const preset = appearancePresets[key];
            const active = settings.preset === key && !settings.overrides;
            return (
              <button
                type="button"
                key={key}
                aria-pressed={active}
                aria-label={preset.name}
                onClick={() => onChange({ ...defaultAppearance, preset: key, scheme: settings.scheme })}
                className="app-control-focus app-touch-target flex min-h-10 cursor-pointer items-center gap-2 rounded-control border px-2.5 text-[13px] hover:bg-surface aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground"
              >
                <span
                  className="size-4 shrink-0 rounded-full"
                  style={{ background: `linear-gradient(135deg, ${preset.light} 55%, ${preset.dark} 55%)` }}
                />
                {key === "default" ? "默认" : preset.name}
                {active && <Check aria-hidden className="ml-auto size-3.5" />}
              </button>
            );
          })}
        </div>
      </div>
      <div
        id="custom-values"
        className={cn("gap-5 border-t pt-4 sm:grid-cols-2 lg:grid lg:grid-cols-1", expanded ? "grid" : "hidden")}
      >
        <div className="grid grid-cols-2 items-start gap-2">
          <AccentField label="浅色主色" value={values.light} onChange={(light) => change({ light })} />
          <AccentField label="深色主色" value={values.dark} onChange={(dark) => change({ dark })} />
        </div>
        <div className="grid gap-2">
          <span className="font-medium">基础色</span>
          <Choices
            label="基础色"
            options={{ cool: "冷灰", neutral: "中性", warm: "暖灰" }}
            value={values.base}
            onChange={(base) => change({ base })}
          />
        </div>
        {(["radius", "bodySize"] as const).map((key) => {
          const label = key === "radius" ? "基准圆角" : "正文字号";
          return (
            <label key={key} className="grid gap-1.5">
              <span className="flex justify-between font-medium">
                {label}
                <span className="text-caption text-muted-foreground tabular-nums">{values[key]} px</span>
              </span>
              <input
                type="range"
                aria-label={label}
                {...appearanceLimits[key]}
                value={values[key]}
                onChange={(event) => change({ [key]: event.target.valueAsNumber })}
                className="app-control-focus h-5 w-full cursor-pointer accent-primary pointer-coarse:h-11"
              />
            </label>
          );
        })}
        <div className="grid gap-2">
          <span className="font-medium">界面密度</span>
          <Choices
            label="界面密度"
            options={{ compact: "紧凑", standard: "标准", relaxed: "宽松" }}
            value={values.density}
            onChange={(density) => change({ density })}
          />
        </div>
      </div>
    </aside>
  );
}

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
          <Adjustments settings={settings} onChange={setSettings} />
          <section className="grid min-w-0 gap-4" aria-label="实时预览">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-semibold">明暗对照</h2>
              <Choices<NotebookScene | "controls">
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
