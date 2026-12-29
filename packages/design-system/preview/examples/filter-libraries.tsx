import { useState } from "react";
import { CollectionToolbar } from "design-system/components/collection/collection-toolbar";
import { SearchInput } from "design-system/components/search-input";
import { SegmentedControl } from "design-system/components/segmented-control";
import { Button } from "design-system/components/ui/button";

const libraries = [
  { name: "产品设计规范", scope: "team" },
  { name: "用户访谈记录", scope: "team" },
  { name: "写作灵感", scope: "personal" },
  { name: "研发手册", scope: "team" },
  { name: "阅读笔记", scope: "personal" },
  { name: "项目周报", scope: "team" },
];
const scopes = { all: "全部", personal: "个人", team: "团队" };

export const Example = () => {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<keyof typeof scopes>("all");
  const visible = libraries.filter(
    (row) => (scope === "all" || row.scope === scope) && row.name.includes(query.trim()),
  );
  return (
    <div className="grid w-full min-w-0 gap-3">
      <CollectionToolbar
        aria-label="筛选知识库"
        search={<SearchInput label="搜索知识库" value={query} onChange={setQuery} />}
        actions={
          <Button
            variant="ghost"
            size="sm"
            disabled={!query && scope === "all"}
            onClick={() => {
              setScope("all");
              setQuery("");
            }}
          >
            重置条件
          </Button>
        }
      >
        <SegmentedControl label="所属空间" options={scopes} value={scope} onChange={setScope} />
      </CollectionToolbar>
      <output className="border-t pt-3 text-caption text-muted-foreground">共 {visible.length} 个知识库</output>
      <ul className="flex flex-wrap gap-2 text-label">
        {visible.map((row) => (
          <li key={row.name} className="rounded-control border px-3 py-2">
            {row.name}
          </li>
        ))}
        {!visible.length && <li>没有匹配的知识库，请调整筛选条件。</li>}
      </ul>
    </div>
  );
};
