import { sample } from "./sample.ts";

const react = 'import { useState } from "react";';

export const pageHeaderSample = ({ actions = true, toolbar = true } = {}) => {
  const imports = [
    (actions || toolbar) && react,
    actions && 'import { Plus } from "lucide-react";',
    actions && 'import { Button } from "design-system/components/ui/button";',
    toolbar && 'import { SegmentedControl } from "design-system/components/segmented-control";',
  ];
  const setup = [
    actions && "const [drafts, setDrafts] = useState(3);",
    toolbar && 'const [view, setView] = useState<"all" | "published" | "drafts">("all");',
    toolbar &&
      (actions
        ? "const counts = { all: 12 + drafts, published: 12, drafts };"
        : "const counts = { all: 15, published: 12, drafts: 3 };"),
    actions && "const addDraft = () => {",
    actions && "  setDrafts((count) => count + 1);",
    actions && toolbar && '  setView("drafts");',
    actions && "};",
  ];
  const count = toolbar ? "counts[view]" : "12 + drafts";
  const jsx = [
    "<PageHeader",
    '  title="我的笔记"',
    actions || toolbar ? `  description={"共 " + ${count} + " 篇笔记"}` : '  description="共 15 篇笔记"',
    actions &&
      `  actions={
    <Button onClick={addDraft}>
      <Plus aria-hidden />
      新建草稿
    </Button>
  }`,
    toolbar &&
      `  toolbar={
    <SegmentedControl
      label="笔记状态"
      options={{ all: "全部", published: "已发布", drafts: "草稿" }}
      value={view}
      onChange={setView}
    />
  }`,
    "/>",
  ];
  return sample("page-header", "页头", "PageHeader", jsx.filter(Boolean).join("\n"), {
    directory: "",
    keywords: "页面标题 头部 操作区 工具栏 actions toolbar",
    extra: imports.filter(Boolean).join("\n"),
    setup: setup.filter(Boolean).join("\n"),
  });
};

export const switchSample = (disabled = false) =>
  sample(
    "switch",
    "开关",
    "Switch",
    `<SettingsRow
  title="自动保存草稿"
  description={autoSave
    ? "开启后，停止输入 2 秒就会自动保存。"
    : "关闭后，需要手动保存草稿。"}
>
  {(control) => (
    <Switch {...control}${disabled ? " disabled" : ""} checked={autoSave} onCheckedChange={setAutoSave} />
  )}
</SettingsRow>`,
    {
      keywords: "自动保存 启用 停用 开启 关闭 立即生效 二值",
      extra: react + '\nimport { SettingsRow } from "design-system/components/settings-row";',
      setup: "const [autoSave, setAutoSave] = useState(true);",
    },
  );
