// These examples live next to the prototypes. No public design-system exports are implied.
function study<const Id extends string>(
  id: Id,
  title: string,
  name: string,
  hint: string,
  body: string,
  { scene = false, imports }: { scene?: boolean; imports?: string } = {},
) {
  const code = [
    'import { useState } from "react";',
    imports ?? "import { " + name + ' } from "./Controls";',
    "\nexport function Example() {",
    ...body.split("\n").map((line) => "  " + line),
    "}",
  ].join("\n");
  return { id, title, name, hint, code, scene };
}

export const studyGroups = [
  {
    title: "输入与筛选",
    items: [
      study(
        "search-input",
        "搜索框",
        "SearchInput",
        "输入后显示清除按钮。清空时保留输入焦点，方便继续查找。",
        `const [query, setQuery] = useState("");
return <SearchInput value={query} onChange={setQuery} />;`,
        { scene: true },
      ),
      study(
        "segmented-control",
        "分段选择",
        "SegmentedControl",
        "在少量互斥选项之间切换。用方向键选择，当前选项始终可见。",
        `const [scope, setScope] = useState<"all" | "personal" | "team">("all");
return (
  <SegmentedControl
    label="知识库范围"
    options={{ all: "全部", personal: "个人", team: "团队" }}
    value={scope}
    onChange={setScope}
  />
);`,
        { scene: true },
      ),
      study(
        "filter-bar",
        "筛选栏",
        "FilterBar",
        "用关键词、范围和收藏条件筛选知识库，列表与结果数同步更新。",
        `const [filters, setFilters] = useState(initialFilters);
return <FilterBar value={filters} onChange={setFilters} />;`,
        { scene: true, imports: 'import { FilterBar, initialFilters } from "./Controls";' },
      ),
    ],
  },
  {
    title: "状态反馈",
    items: [
      study(
        "empty-state",
        "空状态",
        "EmptyState",
        "区分首次使用、没有匹配项和加载失败。每种情况只给出最直接的下一步。",
        `const [filtered, setFiltered] = useState(true);
return filtered
  ? <EmptyState kind="filtered" onAction={() => setFiltered(false)} />
  : <Button onClick={() => setFiltered(true)}>返回空状态</Button>;`,
        {
          scene: true,
          imports: `import { Button } from "design-system/components/ui/button";
import { EmptyState } from "./Controls";`,
        },
      ),
      study(
        "loading-button",
        "加载按钮",
        "LoadingButton",
        "保存时保持按钮宽度并阻止重复提交，失败后保留草稿并提供重试。",
        `const [done, setDone] = useState(false);
const { pending, save } = useSimulatedSave();
return (
  <LoadingButton
    pending={pending}
    done={done}
    idleLabel={done ? "已保存" : "保存更改"}
    pendingLabel="保存中"
    onClick={() => save(() => setDone(true))}
  />
);`,
        {
          imports: `import { LoadingButton } from "./Controls";
import { useSimulatedSave } from "./LibraryScene";`,
        },
      ),
    ],
  },
  {
    title: "表单与设置",
    items: [
      study(
        "form-dialog",
        "表单弹窗",
        "FormDialog",
        "标题和操作栏保持可见。字段错误在输入框下方提示，提交期间锁定关闭操作。",
        `const [open, setOpen] = useState(false);
const [name, setName] = useState("");
return (
  <>
    <Button onClick={() => setOpen(true)}>新建知识库</Button>
    <FormDialog open={open} onClose={() => setOpen(false)}
      onCreate={(item) => setName(item.name)} />
    <output>{name}</output>
  </>
);`,
        {
          scene: true,
          imports: `import { Button } from "design-system/components/ui/button";
import { FormDialog } from "./LibraryScene";`,
        },
      ),
      study(
        "settings-row",
        "设置项",
        "SettingsRow",
        "标题和说明在左侧，控件沿右边缘对齐。关联设置不可用时，说明恢复条件。",
        `const [enabled, setEnabled] = useState(true);
return (
  <SettingsRow title="自动同步" description="保存时同步笔记内容"
    checked={enabled} onChange={setEnabled} />
);`,
      ),
    ],
  },
];

export type Study = (typeof studyGroups)[number]["items"][number];
