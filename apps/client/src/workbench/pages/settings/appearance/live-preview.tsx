import { Check, Moon, Sun } from "lucide-react";
import { AppearanceScope } from "design-system/components/appearance-scope";
import { SegmentedControl } from "design-system/components/segmented-control";
import { appearanceDensities, contrastRatio, type ResolvedAppearance } from "design-system/lib/appearance";
import { NotebookPreview, type NotebookModel } from "design-system/preview";

export function LivePreview({ appearance, model }: { appearance: ResolvedAppearance; model: NotebookModel }) {
  const { mode, name, values, tokens } = appearance;
  const primary = tokens["--primary"];
  const ratio = contrastRatio(primary, tokens["--primary-foreground"]);
  const Icon = mode === "dark" ? Moon : Sun;
  const scheme = mode === "dark" ? "深色" : "浅色";
  return (
    <AppearanceScope
      appearance={appearance}
      role="region"
      aria-label="实时预览"
      className="min-h-full bg-background px-4 py-5 @[960px]/appearance:px-8 @[960px]/appearance:py-[clamp(1rem,calc(8dvh-3rem),1.75rem)]"
    >
      <div className="mx-auto grid max-w-[660px] gap-4 @[960px]/appearance:gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="sr-only text-body font-semibold @[768px]/appearance:not-sr-only">实时预览</h2>
            <span className="inline-flex items-center gap-1.5 text-caption text-muted-foreground">
              <Icon aria-hidden className="size-icon-sm" />
              {scheme}
            </span>
          </div>
          <SegmentedControl
            size="sm"
            label="预览场景"
            options={{ library: "知识库", chat: "对话", form: "表单" }}
            value={model.scene}
            onChange={model.showScene}
          />
        </div>
        <NotebookPreview model={model} />
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 text-caption text-muted-foreground">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-control bg-primary text-body font-medium text-primary-foreground">
              Aa
            </span>
            <div className="grid min-w-0 gap-0.5">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-label font-medium text-foreground">{name}</span>
                <span className="font-mono">{primary.toUpperCase()}</span>
              </div>
              <div className="flex flex-wrap gap-x-3 tabular-nums">
                <span>正文 {values.bodySize} px</span>
                <span>控件 {appearanceDensities[values.density].height} px</span>
                <span>圆角 {values.radius} px</span>
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5">
            <Check aria-hidden className="size-icon text-success" />
            主按钮对比度 <span className="font-mono text-foreground">{ratio.toFixed(2)}∶1</span>
          </span>
        </div>
      </div>
    </AppearanceScope>
  );
}
