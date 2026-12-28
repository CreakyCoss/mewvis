import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, Moon, Sun } from "lucide-react";
import { Button } from "../components/ui/button";
import {
  appearanceLimits,
  appearancePresets,
  defaultAppearance,
  normalizeAppearance,
  resolveAppearance,
  type AppearanceMode,
  type AppearanceSettings,
  type AppearanceValues,
} from "../lib/appearance";
import { cn } from "../lib/utils";

export function PreviewChoices<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Record<T, ReactNode>;
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="flex min-w-0 flex-wrap gap-0.5 rounded-lg bg-muted p-1">
      {(Object.keys(options) as T[]).map((key) => (
        <label
          key={key}
          className="relative flex min-h-7 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-[13px] font-medium whitespace-nowrap text-muted-foreground hover:text-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-xs has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring pointer-coarse:min-h-11"
        >
          <input type="radio" className="sr-only" name={name} checked={value === key} onChange={() => onChange(key)} />
          {options[key]}
        </label>
      ))}
    </div>
  );
}

const validColor = (text: string) => /^#?[\da-f]{6}$/i.test(text);

function AccentField({
  mode,
  value,
  editing,
  edit,
  keepInvalid,
}: {
  mode: AppearanceMode;
  value: string;
  editing: string | undefined;
  edit: (text?: string, complete?: boolean) => void;
  keepInvalid: boolean;
}) {
  const id = useId();
  const label = mode === "light" ? "浅色主色" : "深色主色";
  const Icon = mode === "light" ? Sun : Moon;
  const invalid = editing !== undefined && !validColor(editing);
  const error = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (invalid && document.activeElement?.id === id) error.current?.scrollIntoView({ block: "nearest" });
  }, [id, invalid]);
  return (
    <div className="grid min-w-0 grid-cols-1 gap-2">
      <label htmlFor={id} className="flex items-center gap-1.5 font-medium @[360px]/adjust:sr-only">
        {label}
      </label>
      <div
        className={cn(
          "app-field-focus relative flex h-control items-center rounded-control border pointer-coarse:h-11",
          invalid ? "border-error" : "border-input",
        )}
      >
        <label className="relative flex h-full shrink-0 items-center" title={"选取" + label}>
          <Icon aria-hidden className="ml-2 hidden size-icon-sm text-muted-foreground @[360px]/adjust:block" />
          <span
            className="mx-2 size-4 rounded-[4px] border border-foreground/10 pointer-coarse:mx-3.5"
            style={{ background: value }}
          />
          <input
            aria-label={"选取" + label}
            type="color"
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            value={value}
            onChange={(event) => edit(event.target.value, true)}
          />
        </label>
        <input
          id={id}
          value={editing ?? value.toUpperCase()}
          className="h-full w-0 min-w-0 flex-1 scroll-m-10 font-mono text-caption uppercase outline-none"
          size={7}
          autoComplete="off"
          spellCheck={false}
          maxLength={32}
          aria-invalid={invalid}
          aria-describedby={invalid ? id + "-error" : undefined}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => edit(event.target.value)}
          onBlur={() => {
            if (!keepInvalid || !invalid) edit();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              edit();
              event.currentTarget.select();
            } else if (event.key === "Enter" && !invalid) {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
        />
      </div>
      {invalid && (
        <span ref={error} role="alert" id={id + "-error"} className="scroll-mb-2 text-caption text-error">
          请输入 6 位色值
        </span>
      )}
    </div>
  );
}

export function AppearanceAdjustments({
  embedded = false,
  onValidityChange,
  settings,
  onChange,
}: {
  embedded?: boolean;
  /** Keep invalid edits visible and block the containing form until corrected. */
  onValidityChange?: (valid: boolean) => void;
  settings: AppearanceSettings;
  onChange: (settings: AppearanceSettings) => void;
}) {
  const fields = useId();
  const [expanded, setExpanded] = useState(false);
  const { values, name } = resolveAppearance(settings);
  const [edits, setEdits] = useState<Partial<Record<AppearanceMode, string>>>({});
  function editColor(mode: AppearanceMode, text?: string, complete = false) {
    const next = { ...edits };
    if (text === undefined || complete) delete next[mode];
    else next[mode] = text;
    setEdits(next);
    onValidityChange?.(Object.values(next).every(validColor));
    if (text && validColor(text)) change({ [mode]: text.startsWith("#") ? text : "#" + text });
  }
  const row = "grid gap-2 @[360px]/adjust:grid-cols-[4.75rem_minmax(0,1fr)] @[360px]/adjust:items-center";
  function change(patch: Partial<AppearanceValues>) {
    onChange(normalizeAppearance({ ...settings, overrides: { ...settings.overrides, ...patch } }));
  }

  return (
    <aside
      className={cn(
        "grid min-w-0 content-start gap-5 text-label",
        embedded ? "@container/adjust" : "app-panel rounded-panel p-3 lg:p-inset",
      )}
      aria-label="样式参数"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">样式预设</h2>
          <span className={cn("text-caption text-muted-foreground", !embedded && "hidden lg:block")}>
            {settings.overrides ? appearancePresets[settings.preset].name + " · " : ""}
            {name}
          </span>
          {!embedded && (
            <Button
              variant="ghost"
              size="sm"
              className="lg:hidden"
              aria-expanded={expanded}
              aria-controls={fields}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "收起参数" : "调整参数"}
              <ChevronDown aria-hidden className={expanded ? "rotate-180" : undefined} />
            </Button>
          )}
        </div>
        <div
          className={cn(
            "grid grid-cols-2 gap-2 @[350px]/adjust:grid-cols-3",
            !embedded && "sm:grid-cols-3 lg:grid-cols-2",
          )}
        >
          {(Object.keys(appearancePresets) as AppearanceSettings["preset"][]).map((key) => {
            const preset = appearancePresets[key];
            const active = settings.preset === key && !settings.overrides;
            return (
              <button
                type="button"
                key={key}
                aria-pressed={active}
                aria-label={preset.name}
                onClick={() => {
                  setEdits({});
                  onValidityChange?.(true);
                  onChange({ ...defaultAppearance, preset: key, scheme: settings.scheme });
                }}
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
        id={fields}
        className={cn(
          "border-t pt-4",
          embedded
            ? "grid gap-4 @[360px]/adjust:gap-5"
            : ["gap-5 sm:grid-cols-2 lg:grid lg:grid-cols-1", expanded ? "grid" : "hidden"],
        )}
      >
        {embedded && <h2 className="hidden font-semibold @[360px]/adjust:block">自定义样式</h2>}
        <div className={row}>
          <span className="font-medium">基础色</span>
          <PreviewChoices
            label="基础色"
            options={{ cool: "冷灰", neutral: "中性", warm: "暖灰" }}
            value={values.base}
            onChange={(base) => change({ base })}
          />
        </div>
        <div className={row}>
          <span className="hidden font-medium @[360px]/adjust:block">主色</span>
          <div className="grid grid-cols-2 items-start gap-2">
            {(["light", "dark"] as const).map((mode) => (
              <AccentField
                key={mode}
                mode={mode}
                value={values[mode]}
                editing={edits[mode]}
                keepInvalid={!!onValidityChange}
                edit={(text, complete) => editColor(mode, text, complete)}
              />
            ))}
          </div>
        </div>
        {(["radius", "bodySize"] as const).map((key) => {
          const label = key === "radius" ? "基准圆角" : "正文字号";
          return (
            <label
              key={key}
              className="grid gap-1.5 @[360px]/adjust:grid-cols-[4.75rem_minmax(0,1fr)_3.5rem] @[360px]/adjust:items-center"
            >
              <span className="flex justify-between font-medium @[360px]/adjust:contents">
                {label}
                <span className="text-caption text-muted-foreground tabular-nums @[360px]/adjust:order-last @[360px]/adjust:text-right">
                  {values[key]} px
                </span>
              </span>
              <input
                type="range"
                aria-label={label}
                aria-valuetext={values[key] + " 像素"}
                {...appearanceLimits[key]}
                value={values[key]}
                onChange={(event) => change({ [key]: event.target.valueAsNumber })}
                className="app-control-focus h-5 w-full cursor-pointer accent-primary pointer-coarse:h-11"
              />
            </label>
          );
        })}
        <div className={row}>
          <span className="font-medium">界面密度</span>
          <PreviewChoices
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
