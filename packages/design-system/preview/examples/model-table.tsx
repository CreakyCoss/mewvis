import { useLayoutEffect, useRef, useState } from "react";
import { Layers, Orbit, Sparkle, Triangle } from "lucide-react";
import { DataTable, type TableSort } from "design-system/components/collection/data-table";
import { CollectionToolbar } from "design-system/components/collection/collection-toolbar";
import { FormDialog } from "design-system/components/form-dialog";
import { SearchInput } from "design-system/components/search-input";
import { Button } from "design-system/components/ui/button";
import { Empty } from "design-system/components/ui/empty";
import { FormField } from "design-system/components/ui/field";
import { Input } from "design-system/components/ui/input";
import { NativeSelect } from "design-system/components/ui/native-select";
import { PaginationControls } from "design-system/components/ui/pagination";
import { Switch } from "design-system/components/ui/switch";
import { useForm } from "design-system/hooks/use-form";
import { useSelection } from "design-system/hooks/use-selection";

const atlas = { icon: Triangle, color: "bg-primary-subtle text-primary" };
const orion = { icon: Orbit, color: "bg-success-subtle text-success" };
const lumen = { icon: Layers, color: "bg-info-subtle text-info" };
const ember = { icon: Sparkle, color: "bg-warning-subtle text-warning" };
const models = [
  { ...atlas, id: "atlas-pro-v3", name: "Atlas Pro", role: "长文分析", context: 512, active: true },
  { ...orion, id: "orion-vision", name: "Orion Vision", role: "图像理解", context: 256, active: true },
  { ...lumen, id: "lumen-code-2", name: "Lumen Code", role: "代码生成", context: 200, active: false },
  { ...atlas, id: "atlas-flash", name: "Atlas Flash", role: "文本对话", context: 128, active: true },
  { ...ember, id: "ember-chat-v2", name: "Ember Chat", role: "文本对话", context: 96, active: true },
  { ...orion, id: "orion-mini", name: "Orion Mini", role: "图像理解", context: 64, active: false },
  { ...lumen, id: "lumen-swift", name: "Lumen Swift", role: "代码生成", context: 48, active: true },
  { ...ember, id: "ember-lite", name: "Ember Lite", role: "文本对话", context: 32, active: true },
];

type Model = (typeof models)[number];
const pageSize = 5;

const identity = (row: Model) => (
  <div className="flex min-w-0 items-center gap-2.5">
    <span className={"grid size-8 shrink-0 place-items-center rounded-control @max-[31rem]/table:hidden " + row.color}>
      <row.icon aria-hidden className="size-icon-lg" />
    </span>
    <div className="min-w-0 whitespace-normal wrap-anywhere">
      <div className="font-medium">{row.name}</div>
      <div className="text-caption text-muted-foreground">
        <span className="@max-[30rem]/table:hidden">{row.id}</span>
        <span className="@min-[37rem]/table:hidden">
          <span className="@max-[30rem]/table:hidden"> · </span>
          {row.role}
        </span>
        <span className="@min-[26rem]/table:hidden"> · {row.context}K</span>
      </div>
    </div>
  </div>
);

export const Example = () => {
  const [items, setItems] = useState(models);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<TableSort>({ column: "context", direction: "descending" });
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<Model>();
  const trigger = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    // An edit can move the row off this page or remove it from the filtered results.
    if (!editing && !trigger.current?.isConnected) trigger.current = search.current;
  }, [editing]);
  const editor = useForm({
    initialValues: { name: "", role: "", active: true },
    validate: ({ name }) => {
      if (!name.trim()) return { name: "请输入显示名称" };
      if (items.some((row) => row.id !== editing?.id && row.name.toLowerCase() === name.trim().toLowerCase())) {
        return { name: "名称已存在，请换一个名称" };
      }
      return {};
    },
    onSubmit: (values) => {
      const name = values.name.trim();
      setItems((prev) => prev.map((row) => (row.id === editing?.id ? { ...row, ...values, name } : row)));
      setNotice("已保存 " + name);
      setEditing(undefined);
    },
  });

  const matches = items
    .filter((row) => {
      const text = [row.id, row.name, row.role].join(" ").toLowerCase();
      return text.includes(query.trim().toLowerCase()) && (filter === "all" || row.active === (filter === "on"));
    })
    .sort((a, b) => {
      const order = sort.column === "name" ? a.name.localeCompare(b.name, "zh-CN") : a.context - b.context;
      return sort.direction === "ascending" ? order : -order;
    });
  const current = Math.min(page, Math.max(1, Math.ceil(matches.length / pageSize)));
  const rows = matches.slice((current - 1) * pageSize, current * pageSize);
  const selection = useSelection({ visibleKeys: rows.map((row) => row.id) });
  const checked = rows.filter((row) => selection.has(row.id));
  const change = (active: boolean) => {
    const ids = new Set(checked.filter((row) => row.active !== active).map((row) => row.id));
    setItems((prev) => prev.map((row) => (ids.has(row.id) ? { ...row, active } : row)));
    selection.selectVisible(false);
    setNotice("已" + (active ? "启用" : "停用") + "本页 " + ids.size + " 个模型");
  };
  const updateFilter = (text: string, state: string) => {
    setQuery(text);
    setFilter(state);
    setPage(1);
    setNotice("");
  };

  return (
    <div className="@container/models grid w-full min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[18px] font-semibold">模型管理</h3>
          <p className="mt-0.5 text-caption text-muted-foreground">
            已启用 {items.filter((row) => row.active).length} 个，共 {items.length} 个
          </p>
        </div>
        <CollectionToolbar aria-label="筛选模型" className="w-full @min-[31rem]/models:w-80">
          <SearchInput
            ref={search}
            label="搜索模型"
            clearLabel="清空模型搜索"
            containerClassName="flex-1"
            value={query}
            onChange={(text) => updateFilter(text, filter)}
          />
          <NativeSelect
            aria-label="按状态筛选"
            value={filter}
            onChange={(event) => updateFilter(query, event.target.value)}
          >
            <option value="all">全部状态</option>
            <option value="on">已启用</option>
            <option value="off">已停用</option>
          </NativeSelect>
        </CollectionToolbar>
      </div>
      {selection.count > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-primary-subtle px-3 py-2">
          <output className="text-caption text-primary">
            本页已选 {checked.length} 项{selection.hiddenCount > 0 && " · 另有 " + selection.hiddenCount + " 项未显示"}
          </output>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              disabled={!checked.some((row) => !row.active)}
              onClick={() => change(true)}
            >
              启用本页所选
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!checked.some((row) => row.active)}
              onClick={() => change(false)}
            >
              停用本页所选
            </Button>
            <Button size="sm" variant="ghost" onClick={selection.clear}>
              清空选择
            </Button>
          </div>
        </div>
      )}
      <div className="min-w-0 overflow-hidden rounded-control border">
        <DataTable
          label="模型配置"
          rows={rows}
          rowKey={(row) => row.id}
          className="table-fixed"
          selection={selection}
          rowLabel={(row) => row.name}
          selectAllLabel="选择本页全部模型"
          sort={sort}
          onSortChange={(next) => {
            setSort(next);
            setPage(1);
          }}
          empty={
            <Empty
              title="没有匹配的模型"
              description="试试其他名称或状态。"
              action={
                <Button variant="outline" size="sm" onClick={() => updateFilter("", "all")}>
                  清除筛选
                </Button>
              }
            />
          }
          columns={[
            { id: "name", title: "模型", sortable: true, cell: identity, className: "@max-[26rem]/table:px-1" },
            { id: "role", title: "用途", className: "w-[18%] @max-[37rem]/table:hidden", cell: (row) => row.role },
            {
              id: "context",
              title: "上下文",
              sortable: true,
              align: "end",
              className: "w-28 pe-6 @max-[37rem]/table:w-24 @max-[37rem]/table:pe-3 @max-[26rem]/table:hidden",
              cell: (row) => row.context + "K",
            },
            {
              id: "active",
              title: "状态",
              className: "w-28 @max-[37rem]/table:w-20 @max-[26rem]/table:w-16 @max-[26rem]/table:px-1",
              cell: (row) => (
                <span
                  className={
                    "inline-flex items-center gap-1.5 text-[13px] " +
                    (row.active ? "text-success" : "text-muted-foreground")
                  }
                >
                  <span className="size-1.5 rounded-full bg-current" />
                  {row.active ? "已启用" : "已停用"}
                </span>
              ),
            },
            {
              id: "action",
              title: "操作",
              align: "end",
              className: "w-20 @max-[37rem]/table:w-14 @max-[37rem]/table:ps-1 @max-[37rem]/table:last:pe-2",
              cell: (row) => (
                <Button
                  size="sm"
                  variant="ghost"
                  className="-me-1 px-1 text-primary"
                  aria-label={"编辑 " + row.name}
                  onClick={(event) => {
                    trigger.current = event.currentTarget;
                    editor.reset({ name: row.name, role: row.role, active: row.active });
                    setEditing(row);
                  }}
                >
                  编辑
                </Button>
              ),
            },
          ]}
        />
      </div>
      <PaginationControls
        page={current}
        pageSize={pageSize}
        total={matches.length}
        onPageChange={(next) => {
          setNotice("");
          setPage(next);
        }}
        label="模型分页"
      />
      {notice && <output className="text-caption text-success wrap-anywhere">{notice}</output>}
      <FormDialog
        {...editor.formProps}
        open={!!editing}
        title="编辑模型"
        description={editing?.id}
        returnFocusRef={trigger}
        onRequestClose={() => setEditing(undefined)}
        submitLabel="保存修改"
        submitDisabled={!editor.dirty}
      >
        <FormField label="显示名称" error={editor.errors.name}>
          {(control) => (
            <Input
              {...control}
              maxLength={26}
              value={editor.values.name}
              onChange={(event) => editor.setValue("name", event.target.value)}
            />
          )}
        </FormField>
        <FormField label="主要用途">
          {(control) => (
            <NativeSelect
              {...control}
              className="w-full"
              value={editor.values.role}
              onChange={(event) => editor.setValue("role", event.target.value)}
            >
              {["文本对话", "图像理解", "代码生成", "长文分析"].map((role) => (
                <option key={role}>{role}</option>
              ))}
            </NativeSelect>
          )}
        </FormField>
        <label className="flex items-center justify-between font-medium">
          允许使用
          <Switch checked={editor.values.active} onCheckedChange={(active) => editor.setValue("active", active)} />
        </label>
      </FormDialog>
    </div>
  );
};
