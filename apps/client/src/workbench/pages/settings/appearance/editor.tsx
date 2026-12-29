import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Check, LoaderCircle, Monitor, Moon, RotateCcw, Sun } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "design-system/components/page-header";
import { SegmentedControl } from "design-system/components/segmented-control";
import { Button } from "design-system/components/ui/button";
import {
  defaultAppearance,
  resolveAppearance,
  sameAppearance,
  type AppearanceSettings,
} from "design-system/lib/appearance";
import { cn } from "design-system/lib/utils";
import { AppearanceAdjustments, useNotebookPreview } from "design-system/preview";
import { refreshAppearance, saveAppearance, useAppearanceStore } from "@/workbench/appearance/store";
import { LivePreview } from "./live-preview";

const modes = {
  system: (
    <>
      <Monitor aria-hidden className="size-icon-sm" />
      跟随系统
    </>
  ),
  light: (
    <>
      <Sun aria-hidden className="size-icon-sm" />
      浅色
    </>
  ),
  dark: (
    <>
      <Moon aria-hidden className="size-icon-sm" />
      深色
    </>
  ),
};

function ColorCorrections({ settings }: { settings: AppearanceSettings }) {
  const changes = (["light", "dark"] as const).flatMap((mode) => {
    const { tokens, values } = resolveAppearance({ ...settings, scheme: mode });
    const primary = tokens["--primary"];
    return primary === values[mode]
      ? []
      : [(mode === "light" ? "浅色" : "深色") + "主色调整为 " + primary.toUpperCase()];
  });
  if (!changes.length) return null;
  return (
    <p role="status" className="text-caption text-muted-foreground">
      为保证文字对比度，{changes.join("，")}。保留输入值，预览和应用时使用调整后的颜色。
    </p>
  );
}

interface Draft {
  settings: AppearanceSettings;
  original: AppearanceSettings;
}

export default function AppearanceEditor() {
  const navigate = useNavigate();
  const { applied, systemMode, syncFailed } = useAppearanceStore();
  const [saving, setSaving] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [valid, setValid] = useState(true);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"adjust" | "preview">("adjust");
  const model = useNotebookPreview();
  const settings = draft?.settings ?? applied;
  const appearance = resolveAppearance(settings, systemMode);
  const dirty = !valid || !sameAppearance(settings, applied);
  const conflict = dirty && draft && !sameAppearance(draft.original, applied);

  // If another window applied this exact draft, follow subsequent changes too.
  useEffect(() => {
    if (draft && !dirty) {
      setDraft(null);
      setError("");
    }
  }, [draft, dirty]);

  function validate(nextValid: boolean) {
    setValid(nextValid);
    if (!nextValid) setDraft((previous) => previous ?? { settings: applied, original: applied });
  }
  function change(next: AppearanceSettings) {
    setError("");
    setDraft({ settings: next, original: draft?.original ?? applied });
  }
  function reset(next: AppearanceSettings) {
    setRevision((value) => value + 1);
    setValid(true);
    change(next);
  }
  function cancel() {
    void navigate("/settings", { replace: true });
  }
  async function apply() {
    if (saving || !dirty || !valid) return;
    setSaving(true);
    setError("");
    try {
      const cached = await saveAppearance(settings);
      if (!mounted.current) return;
      setDraft(null);
      if (cached) toast.success("外观已应用并保存在本机");
      else toast.info("外观已保存。启动缓存不可用，下次启动时将从配置库恢复。");
    } catch {
      if (mounted.current) setError("无法保存外观。当前试调已保留，请检查本机服务和配置库后重试。");
    } finally {
      if (mounted.current) setSaving(false);
    }
  }

  return (
    <section
      aria-busy={saving}
      inert={saving}
      className="@container/appearance flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-card"
    >
      <PageHeader
        title="外观"
        titleAs="h1"
        backLabel="返回设置"
        onBack={() => void navigate("/settings")}
        className={cn(
          "@max-[560px]/appearance:[--page-header-height:4rem] @max-[560px]/appearance:[--page-header-padding-y:0.625rem]",
          "@max-[560px]/appearance:[&_[data-slot=page-header-description]]:sr-only",
        )}
        description="外观保存在本机，工作台和接入主题的应用会同步更新。"
        titleAction={
          dirty && (
            <span
              role="status"
              className={cn(
                "rounded-full px-2 py-0.5 text-caption font-medium",
                valid ? "bg-accent text-accent-foreground" : "bg-error/10 text-error",
              )}
            >
              {valid ? "未应用" : "色值有误"}
            </span>
          )
        }
      />
      <div className="shrink-0 border-b px-4 py-2 @[768px]/appearance:hidden">
        <SegmentedControl
          size="sm"
          label="外观页面"
          options={{ adjust: "样式设置", preview: "实时预览" }}
          value={tab}
          onChange={setTab}
        />
      </div>
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] @[768px]/appearance:grid-cols-[minmax(0,0.93fr)_minmax(0,1.07fr)]">
        <div
          className={cn(
            "min-w-0 overflow-auto overscroll-contain px-4 py-5 @[960px]/appearance:px-8 @[960px]/appearance:py-7",
            tab !== "adjust" && "hidden @[768px]/appearance:block",
          )}
        >
          <div className="mx-auto grid max-w-[540px] gap-6">
            <div className="grid gap-3">
              <h2 className="text-label font-semibold">外观模式</h2>
              <SegmentedControl
                size="sm"
                label="外观模式"
                options={modes}
                value={settings.scheme}
                onChange={(scheme) => change({ ...settings, scheme })}
              />
            </div>
            <AppearanceAdjustments
              key={revision}
              embedded
              settings={settings}
              onChange={change}
              onValidityChange={validate}
            />
            <ColorCorrections settings={settings} />
          </div>
        </div>
        <div
          className={cn(
            "min-w-0 overflow-auto overscroll-contain @[768px]/appearance:border-l",
            tab !== "preview" && "hidden @[768px]/appearance:block",
          )}
        >
          <LivePreview appearance={appearance} model={model} />
        </div>
      </div>
      <footer
        role="group"
        aria-label="外观操作"
        className="max-h-[45%] shrink-0 space-y-3 overflow-y-auto border-t bg-card px-3 py-3 @[480px]/appearance:px-4 @[960px]/appearance:px-8 @[960px]/appearance:py-4"
      >
        {syncFailed && !error && (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-label">
            暂时无法与配置库同步外观，已保留当前样式。
            <Button variant="link" size="sm" onClick={() => void refreshAppearance()}>
              重新读取
            </Button>
          </div>
        )}
        {conflict && (
          <div role="status" className="flex flex-wrap items-center gap-2 text-label">
            其他窗口已更新外观。继续应用将覆盖那次更改。
            <Button variant="link" size="sm" onClick={() => reset(applied)}>
              载入新样式
            </Button>
          </div>
        )}
        {error && (
          <p role="alert" className="text-label text-error">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            aria-label="恢复默认"
            title="恢复默认"
            className="gap-2 px-2 text-muted-foreground disabled:opacity-65 @[480px]/appearance:-ml-2"
            disabled={valid && sameAppearance(settings, defaultAppearance)}
            onClick={() => reset(defaultAppearance)}
          >
            <RotateCcw aria-hidden />
            <span className="hidden @[360px]/appearance:inline">恢复默认</span>
          </Button>
          <div className="ml-auto flex items-center gap-2 @[480px]/appearance:gap-3">
            <Button variant="outline" className="min-w-15 @[400px]/appearance:min-w-20" onClick={cancel}>
              取消
            </Button>
            <Button
              className="min-w-23 gap-2 px-3 font-semibold disabled:shadow-none @[400px]/appearance:min-w-30 @[400px]/appearance:px-5"
              disabled={saving || !dirty || !valid}
              onClick={apply}
            >
              {saving ? <LoaderCircle aria-hidden className="motion-safe:animate-spin" /> : <Check aria-hidden />}
              {saving ? "正在保存" : "应用样式"}
            </Button>
          </div>
        </div>
      </footer>
    </section>
  );
}
