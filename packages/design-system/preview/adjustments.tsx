import { useId, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "../components/ui/button";
import {
  appearanceLimits,
  appearancePresets,
  defaultAppearance,
  normalizeAppearance,
  resolveAppearance,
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

export function AppearanceAdjustments({
  embedded = false,
  settings,
  onChange,
}: {
  embedded?: boolean;
  settings: AppearanceSettings;
  onChange: (settings: AppearanceSettings) => void;
}) {
  const fields = useId();
  const [expanded, setExpanded] = useState(false);
  const { values, name } = resolveAppearance(settings);
  function change(patch: Partial<AppearanceValues>) {
    onChange(normalizeAppearance({ ...settings, overrides: { ...settings.overrides, ...patch } }));
  }

  return (
    <aside
      className={cn(
        "grid min-w-0 content-start gap-5 text-label",
        !embedded && "app-panel rounded-panel p-3 lg:p-inset",
      )}
      aria-label="样式参数"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">样式预设</h2>
          <span className={cn("text-caption text-muted-foreground", !embedded && "hidden lg:block")}>{name}</span>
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
        <div className={cn("grid grid-cols-2 gap-2", !embedded && "sm:grid-cols-3 lg:grid-cols-2")}>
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
        id={fields}
        className={cn(
          "gap-5 border-t pt-4",
          embedded ? "grid" : ["sm:grid-cols-2 lg:grid lg:grid-cols-1", expanded ? "grid" : "hidden"],
        )}
      >
        <div className="grid grid-cols-2 items-start gap-2">
          <AccentField label="浅色主色" value={values.light} onChange={(light) => change({ light })} />
          <AccentField label="深色主色" value={values.dark} onChange={(dark) => change({ dark })} />
        </div>
        <div className="grid gap-2">
          <span className="font-medium">基础色</span>
          <PreviewChoices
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
