import { useState } from "react";
import { DataTable, type TableSort } from "design-system/components/collection/data-table";
import { Button } from "design-system/components/ui/button";
import { useSelection } from "design-system/hooks/use-selection";

const libraries = [
  { id: 1, name: "产品设计规范", scope: "团队", count: 128, updated: "10 分钟前" },
  { id: 2, name: "用户访谈记录", scope: "团队", count: 43, updated: "2 小时前" },
  { id: 3, name: "写作灵感", scope: "个人", count: 27, updated: "昨天" },
  { id: 4, name: "研发手册", scope: "团队", count: 86, updated: "12 月 26 日" },
];

export const Example = () => {
  const [sort, setSort] = useState<TableSort>({ column: "count", direction: "descending" });
  const rows = [...libraries].sort((a, b) => {
    const order = sort.column === "count" ? a.count - b.count : a.name.localeCompare(b.name, "zh-CN");
    return sort.direction === "ascending" ? order : -order;
  });
  const selection = useSelection({ visibleKeys: rows.map((row) => row.id) });
  const count = rows.reduce((sum, row) => sum + (selection.has(row.id) ? row.count : 0), 0);
  return (
    <div className="w-full min-w-0 overflow-hidden rounded-control border">
      <DataTable
        label="知识库"
        rows={rows}
        rowKey={(row) => row.id}
        sort={sort}
        onSortChange={setSort}
        selection={selection}
        rowLabel={(row) => row.name}
        columns={[
          {
            id: "name",
            title: "名称",
            sortable: true,
            className: "whitespace-normal wrap-anywhere",
            cell: (row) => row.name,
          },
          { id: "scope", title: "范围", className: "@max-[25rem]/table:hidden", cell: (row) => row.scope },
          { id: "updated", title: "最近更新", className: "@max-[32rem]/table:hidden", cell: (row) => row.updated },
          { id: "count", title: "文档数", sortable: true, align: "end", cell: (row) => row.count },
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2 text-caption">
        <output className="text-muted-foreground">
          已选 {selection.count} 个知识库，共 {count} 篇文档
        </output>
        <Button variant="ghost" size="sm" disabled={!selection.count} onClick={selection.clear}>
          清空选择
        </Button>
      </div>
    </div>
  );
};
