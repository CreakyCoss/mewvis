import { useState } from "react";
import { Plus } from "lucide-react";
import { AppearanceScope } from "design-system/components/appearance-scope";
import { Markdown } from "design-system/components/markdown";
import { PageHeader } from "design-system/components/page-header";
import { SegmentedControl } from "design-system/components/segmented-control";
import { SettingsRow } from "design-system/components/settings-row";
import { Switch } from "design-system/components/ui/switch";
import { Button } from "design-system/components/ui/button";
import { defaultAppearance, resolveAppearance } from "design-system/lib/appearance";

export function Header({ actions = true, toolbar = true }) {
  const [drafts, setDrafts] = useState(3);
  const [view, setView] = useState<"all" | "published" | "drafts">("all");
  const counts = { all: 12 + drafts, published: 12, drafts };
  const addDraft = () => {
    setDrafts((count) => count + 1);
    if (toolbar) setView("drafts");
  };
  return (
    <div className="w-full overflow-hidden rounded-panel border bg-card">
      <PageHeader
        title="我的笔记"
        description={"共 " + counts[toolbar ? view : "all"] + " 篇笔记"}
        actions={
          actions && (
            <Button onClick={addDraft}>
              <Plus aria-hidden />
              新建草稿
            </Button>
          )
        }
        toolbar={
          toolbar && (
            <SegmentedControl
              label="笔记状态"
              options={{ all: "全部", published: "已发布", drafts: "草稿" }}
              value={view}
              onChange={setView}
            />
          )
        }
      />
    </div>
  );
}

export function AutoSave({ disabled = false }) {
  const [autoSave, setAutoSave] = useState(true);
  return (
    <div className="w-full rounded-panel border bg-card px-inset">
      <SettingsRow
        title="自动保存草稿"
        description={autoSave ? "开启后，停止输入 2 秒就会自动保存。" : "关闭后，需要手动保存草稿。"}
      >
        {(control) => <Switch {...control} disabled={disabled} checked={autoSave} onCheckedChange={setAutoSave} />}
      </SettingsRow>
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
