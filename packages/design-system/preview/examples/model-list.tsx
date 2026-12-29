import { useState } from "react";
import { DataList } from "design-system/components/collection/selection-list";
import { Button } from "design-system/components/ui/button";
import { Switch } from "design-system/components/ui/switch";
import { useSelection } from "design-system/hooks/use-selection";

const models = [
  { id: "atlas-pro-v3", name: "Atlas Pro", summary: "长文分析 · 512K 上下文", active: true },
  { id: "orion-vision", name: "Orion Vision", summary: "图像理解 · 256K 上下文", active: true },
  { id: "lumen-code-2", name: "Lumen Code", summary: "代码生成 · 200K 上下文", active: false },
  { id: "atlas-flash", name: "Atlas Flash", summary: "文本对话 · 128K 上下文", active: true },
];

export const Example = () => {
  const [rows, setRows] = useState(models);
  const [selectable, setSelectable] = useState(true);
  const selection = useSelection({ visibleKeys: rows.map((row) => row.id) });
  const update = (ids: string[], active: boolean) => {
    setRows((prev) => prev.map((item) => (ids.includes(item.id) ? { ...item, active } : item)));
  };
  return (
    <div className="grid w-full min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-body font-semibold">可用模型</h3>
        <label className="flex items-center gap-2 text-label">
          <Switch
            checked={selectable}
            onCheckedChange={(next) => {
              selection.clear();
              setSelectable(next);
            }}
          />
          允许多选
        </label>
      </div>
      <div className="overflow-hidden rounded-control border">
        <DataList
          label="可用模型"
          rows={rows}
          rowKey={(row) => row.id}
          {...(selectable
            ? { selection, rowLabel: (row: (typeof models)[number]) => row.name }
            : { className: "px-group" })}
          renderItem={(row) => (
            <>
              <span className="font-medium wrap-anywhere">{row.name}</span>
              <span className="text-caption text-muted-foreground">{row.summary}</span>
            </>
          )}
          actions={(row) => (
            <Switch
              aria-label={"启用 " + row.name}
              checked={row.active}
              onCheckedChange={(next) => update([row.id], next)}
            />
          )}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-caption text-muted-foreground">
          <output>
            {selection.count
              ? "已选 " + selection.count + " 项"
              : "已启用 " + rows.filter((row) => row.active).length + " 个模型"}
          </output>
          {!!selection.count && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  update(selection.visible, true);
                  selection.clear();
                }}
              >
                启用所选
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  update(selection.visible, false);
                  selection.clear();
                }}
              >
                停用所选
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
