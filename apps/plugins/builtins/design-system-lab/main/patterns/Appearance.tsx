import { useState } from "react";
import { Check, Monitor, Moon, RotateCcw, Sun } from "lucide-react";
import { AppearanceScope } from "design-system/components/appearance-scope";
import { Page } from "design-system/components/layout/page-layout";
import { SettingsSection } from "design-system/components/layout/settings-section";
import { Stack } from "design-system/components/layout/stack";
import { PageHeader } from "design-system/components/page-header";
import { SegmentedControl } from "design-system/components/segmented-control";
import { SettingsRow } from "design-system/components/settings-row";
import { Button } from "design-system/components/ui/button";
import { Divider } from "design-system/components/ui/separator";
import {
  appearanceLimits,
  appearancePresets,
  defaultAppearance,
  normalizeAppearance,
  resolveAppearance,
  sameAppearance,
  type AppearanceMode,
  type AppearanceSettings,
  type AppearanceValues,
} from "design-system/lib/appearance";
import { presets } from "../appearance";
import type { ScenarioProps } from "./catalog";
import { useDraftGuard, type LeaveGuard } from "./useDraftGuard";

const schemes = [
  { key: "system", title: "跟随系统", Icon: Monitor },
  { key: "light", title: "浅色", Icon: Sun },
  { key: "dark", title: "深色", Icon: Moon },
] as const;

function SampleWindow({ settings, mode }: { settings: AppearanceSettings; mode: AppearanceMode }) {
  const sample = resolveAppearance({ ...settings, scheme: mode });
  return (
    <AppearanceScope aria-hidden className="appearance-scene" appearance={sample}>
      <div className="appearance-window">
        <div className="bg-sidebar">
          <span className="flex gap-0.5">
            <i />
            <i />
            <i />
          </span>
          <b className="bg-primary" />
          <b />
          <b className="w-2/3" />
        </div>
        <div>
          <span className="flex items-center justify-between">
            <b className="w-2/5 bg-muted-foreground/60" />
            <b className="w-1/4 bg-primary" />
          </span>
          <b />
          <b className="w-3/4" />
          <b />
        </div>
      </div>
    </AppearanceScope>
  );
}

export type AppearancePreview = { settings: AppearanceSettings; systemMode: AppearanceMode };

export function Appearance({
  settings,
  systemMode,
  scenario,
  recover,
  guard,
}: AppearancePreview & ScenarioProps & { guard: LeaveGuard }) {
  const [applied, setApplied] = useState<AppearanceSettings | null>(null);
  const [edits, setEdits] = useState<AppearanceSettings | null>(null);
  const [message, setMessage] = useState<"saved" | "failed" | null>(null);
  const saved = applied ?? settings;
  const draft = edits ?? saved;
  const preview = resolveAppearance(draft, systemMode);
  const { values } = preview;
  const dirty = !sameAppearance(draft, saved);
  function edit(next: AppearanceSettings) {
    setMessage(null);
    setEdits(sameAppearance(saved, next) ? null : normalizeAppearance(next));
  }
  function customize(patch: Partial<AppearanceValues>) {
    edit({ ...draft, overrides: { ...draft.overrides, ...patch } });
  }
  function reset() {
    setMessage(null);
    setEdits(null);
  }
  function apply() {
    if (scenario === "failSave") {
      setMessage("failed");
      recover();
      return;
    }
    setApplied(draft);
    setEdits(null);
    setMessage("saved");
  }
  const { discard } = useDraftGuard(dirty, false, reset, guard);
  function slider(key: "radius" | "bodySize", title: string) {
    return (
      <SettingsRow title={title} layout="responsive">
        {(control) => (
          <div className="flex w-full items-center gap-3">
            <input
              {...control}
              type="range"
              {...appearanceLimits[key]}
              step={1}
              value={values[key]}
              aria-valuetext={values[key] + " px"}
              className="app-control-focus app-touch-target h-control min-w-0 flex-1 cursor-pointer accent-primary"
              onChange={(e) => customize({ [key]: e.target.valueAsNumber })}
            />
            <output htmlFor={control.id} className="w-12 text-end text-caption text-muted-foreground tabular-nums">
              {values[key]} px
            </output>
          </div>
        )}
      </SettingsRow>
    );
  }
  return (
    <AppearanceScope appearance={preview} className="h-full bg-card text-foreground">
      <Page
        width="readable"
        header={
          <PageHeader
            variant="plain"
            title="外观"
            actions={
              dirty ? (
                <>
                  <Button variant="ghost" onClick={reset}>
                    取消
                  </Button>
                  <Button onClick={apply}>{message === "failed" ? "重试" : "应用更改"}</Button>
                </>
              ) : (
                <Button
                  variant="ghost"
                  className="text-muted-foreground"
                  disabled={sameAppearance(saved, defaultAppearance)}
                  onClick={() => edit(defaultAppearance)}
                >
                  <RotateCcw aria-hidden />
                  恢复默认
                </Button>
              )
            }
          />
        }
      >
        <Stack gap="inset" className="pb-group">
          {message === "failed" && (
            <p role="alert" className="text-label text-destructive">
              保存失败，已保留修改。
            </p>
          )}
          {message === "saved" && (
            <span role="status" className="sr-only">
              外观已应用到当前范例
            </span>
          )}
          <SettingsSection title="显示模式">
            <div className="appearance-schemes" role="group" aria-label="显示模式">
              {schemes.map(({ key, title, Icon }) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={key === draft.scheme}
                  className="app-control-focus"
                  onClick={() => edit({ ...draft, scheme: key })}
                >
                  <div className="appearance-thumbnail">
                    {key !== "dark" && <SampleWindow settings={draft} mode="light" />}
                    {key !== "light" && <SampleWindow settings={draft} mode="dark" />}
                    {draft.scheme === key && (
                      <span className="appearance-check">
                        <Check className="size-icon-sm" aria-hidden />
                      </span>
                    )}
                  </div>
                  <span className="flex items-center justify-center gap-1.5">
                    <Icon className="size-icon-sm" aria-hidden />
                    {title}
                  </span>
                </button>
              ))}
            </div>
            <SettingsRow title="主题预设" layout="responsive" description={appearancePresets[draft.preset].name}>
              {(control) => (
                <div className="flex flex-wrap items-center justify-between">
                  {presets.map((key) => {
                    const item = appearancePresets[key];
                    const selected = key === draft.preset;
                    return (
                      <button
                        type="button"
                        key={key}
                        {...(selected && control)}
                        className="app-control-focus app-touch-target appearance-swatch"
                        aria-label={item.name}
                        title={item.name}
                        aria-pressed={selected}
                        style={{ color: item[preview.mode] }}
                        onClick={() => edit({ ...defaultAppearance, preset: key, scheme: draft.scheme })}
                      >
                        <span>{selected && <Check className="size-icon text-primary-foreground" aria-hidden />}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </SettingsRow>
            <SettingsRow title="基础色" layout="responsive">
              {(control) => (
                <SegmentedControl
                  {...control}
                  label="基础色"
                  options={{ cool: "冷灰", neutral: "中性", warm: "暖灰" }}
                  value={values.base}
                  onChange={(base) => customize({ base })}
                />
              )}
            </SettingsRow>
          </SettingsSection>
          <Divider />
          <SettingsSection title="文字与布局">
            {slider("bodySize", "正文字号")}
            <SettingsRow title="界面密度" layout="responsive">
              {(control) => (
                <SegmentedControl
                  {...control}
                  label="界面密度"
                  options={{ compact: "紧凑", standard: "标准", relaxed: "宽松" }}
                  value={values.density}
                  onChange={(density) => customize({ density })}
                />
              )}
            </SettingsRow>
            {slider("radius", "圆角大小")}
          </SettingsSection>
        </Stack>
      </Page>
      {discard}
    </AppearanceScope>
  );
}
