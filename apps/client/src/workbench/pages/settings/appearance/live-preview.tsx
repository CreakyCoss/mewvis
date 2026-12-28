import { Check, Moon, Sun } from "lucide-react";
import { AppearanceScope } from "design-system/components/appearance-scope";
import { appearanceDensities, contrastRatio, type ResolvedAppearance } from "design-system/lib/appearance";
import { NotebookPreview, PreviewChoices, type NotebookModel } from "design-system/preview";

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
      className="min-h-full bg-background px-4 py-5 @[960px]/appearance:px-8 @[960px]/appearance:py-7"
    >
      <div className="mx-auto grid max-w-[560px] gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="sr-only text-body font-semibold @[768px]/appearance:not-sr-only">实时预览</h2>
            <span className="inline-flex items-center gap-1 text-caption text-muted-foreground">
              <Icon aria-hidden className="size-icon-sm" />
              {scheme}
            </span>
          </div>
          <PreviewChoices
            label="预览场景"
            options={{ library: "知识库", chat: "对话", form: "表单" }}
            value={model.scene}
            onChange={model.showScene}
          />
        </div>
        <NotebookPreview model={model} />
        <div className="mx-auto grid w-full max-w-[510px] gap-2 text-caption text-muted-foreground">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="inline-flex items-center gap-2">
              <span className="inline-grid size-7 place-items-center rounded-control bg-primary font-medium text-primary-foreground">
                Aa
              </span>
              <span className="font-mono text-foreground">{primary.toUpperCase()}</span>
            </div>
            <span className="inline-flex items-center gap-1.5">
              <Check aria-hidden className="size-icon-sm text-success" />
              主按钮对比度 <span className="font-mono text-foreground">{ratio.toFixed(2)}∶1</span>
            </span>
          </div>
          <p className="leading-relaxed">
            {name} · 正文 {values.bodySize} px · 控件 {appearanceDensities[values.density].height} px · 基准圆角{" "}
            {values.radius} px
          </p>
        </div>
      </div>
    </AppearanceScope>
  );
}
