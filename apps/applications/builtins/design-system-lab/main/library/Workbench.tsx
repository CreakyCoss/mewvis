import { useState } from "react";
import { BookOpen } from "lucide-react";
import { AppearanceScope } from "design-system/components/appearance-scope";
import { Markdown } from "design-system/components/markdown";
import { PageHeader } from "design-system/components/page-header";
import { SegmentedControl } from "design-system/components/segmented-control";
import { Button } from "design-system/components/ui/button";
import { defaultAppearance, resolveAppearance } from "design-system/lib/appearance";

function Header() {
  const [variant, setVariant] = useState<"plain" | "bordered" | "soft">("bordered");
  return (
    <div className="grid w-full gap-3">
      <SegmentedControl
        size="sm"
        label="页头背景"
        options={{ plain: "透明", bordered: "分隔线", soft: "浅底" }}
        value={variant}
        onChange={setVariant}
      />
      <PageHeader icon={<BookOpen />} title="知识库" description="管理笔记与文档" variant={variant} />
    </div>
  );
}

function Article() {
  const [view, setView] = useState<"rendered" | "source">("rendered");
  const text = "**松林湖环线**\n\n- 从北岸码头出发\n- 日落前抵达 `西岸`";
  return (
    <div className="grid w-full gap-3">
      <SegmentedControl
        size="sm"
        label="内容格式"
        options={{ rendered: "渲染", source: "原文" }}
        value={view}
        onChange={setView}
      />
      {view === "rendered" ? (
        <Markdown content={text} />
      ) : (
        <code className="text-caption whitespace-pre-wrap">{text}</code>
      )}
    </div>
  );
}

function ScopedAppearance() {
  const [dark, setDark] = useState(true);
  const appearance = resolveAppearance(
    { ...defaultAppearance, preset: dark ? "pine" : "clay" },
    dark ? "dark" : "light",
  );
  return (
    <AppearanceScope
      appearance={appearance}
      className="grid w-full justify-items-center gap-3 rounded-panel border bg-background p-inset text-foreground"
    >
      <span className="text-label">{dark ? "松青 · 深色" : "陶土 · 浅色"}</span>
      <Button onClick={() => setDark(!dark)}>切换局部外观</Button>
    </AppearanceScope>
  );
}

export const workbench = {
  "page-header": <Header />,
  markdown: <Article />,
  "appearance-scope": <ScopedAppearance />,
};
