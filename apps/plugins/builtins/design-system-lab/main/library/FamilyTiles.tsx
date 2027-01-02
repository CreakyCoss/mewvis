import { ArrowDown, ChevronDown, Plus } from "lucide-react";
import { previews } from "design-system/preview/examples";
import { SearchInput } from "design-system/components/search-input";
import { SettingsRow } from "design-system/components/settings-row";
import { Button } from "design-system/components/ui/button";
import { FormField } from "design-system/components/ui/field";
import { Input } from "design-system/components/ui/input";
import { Checkbox } from "design-system/components/ui/checkbox";
import { PaginationControls } from "design-system/components/ui/pagination";
import { Switch } from "design-system/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "design-system/components/ui/table";

const LabelDemo = previews["control-label"];
const Rename = previews["inline-rename"];

const TableTile = ({ selectable = false }: { selectable?: boolean }) => (
  <div className="w-full overflow-hidden rounded-control border bg-card">
    <Table density="compact" className="text-[12px] [&_td]:h-8 [&_th]:h-7">
      <TableHeader>
        <TableRow>
          {selectable && (
            <TableHead>
              <Checkbox checked="indeterminate" />
            </TableHead>
          )}
          <TableHead>模型</TableHead>
          <TableHead className="text-end">
            {selectable ? (
              <>
                上下文 <ArrowDown className="inline size-3" />
              </>
            ) : (
              "请求数"
            )}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {["Atlas Pro", "Orion Vision"].map((name, index) => (
          <TableRow key={name} className={selectable && !index ? "bg-primary-subtle" : ""}>
            {selectable && (
              <TableCell>
                <Checkbox checked={index === 0} />
              </TableCell>
            )}
            <TableCell>{name}</TableCell>
            <TableCell className="text-end tabular-nums">
              {selectable ? ["512K", "256K"][index] : ["1,824", "716"][index]}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </div>
);

// Show one recognisable part of each large example at gallery scale.
export const familyTiles = {
  table: <TableTile />,
  "data-table": <TableTile selectable />,
  pagination: <PaginationControls label="周报分页" page={1} pageSize={5} total={12} onPageChange={() => {}} />,
  "collection-toolbar": (
    <div className="flex min-w-0 items-center gap-2">
      <SearchInput label="搜索知识库" value="" onChange={() => {}} />
      <Button size="sm" variant="outline">
        团队
        <ChevronDown />
      </Button>
    </div>
  ),
  "selection-list": (
    <div className="grid w-full divide-y text-[13px]">
      {["Atlas Pro", "Orion Vision"].map((name, i) => (
        <div key={name} className="flex items-center justify-between gap-2 py-2">
          <div>
            <p className="font-medium">{name}</p>
            <p className="text-caption text-muted-foreground">{i ? "图像理解" : "长文分析"}</p>
          </div>
          <Switch aria-label={name} checked={!i} />
        </div>
      ))}
    </div>
  ),
  form: (
    <div className="grid w-full gap-2">
      <Input readOnly aria-label="显示名称" value="Atlas Pro" />
      <div className="flex items-center justify-end gap-2">
        <Button size="sm" variant="outline">
          取消
        </Button>
        <Button size="sm">保存修改</Button>
      </div>
    </div>
  ),
  "form-dialog": (
    <Button>
      <Plus aria-hidden />
      新建知识库
    </Button>
  ),
  "inline-edit": <Rename />,
  field: (
    <FormField label="笔记标题" error="标题不能为空">
      {(props) => <Input {...props} placeholder="输入笔记标题" />}
    </FormField>
  ),
  label: <LabelDemo />,
  "settings-row": (
    <SettingsRow title="保留草稿" className="w-full" description="切换对话时保留输入">
      {(props) => <Switch {...props} defaultChecked />}
    </SettingsRow>
  ),
  "settings-section": (
    <div className="grid w-full divide-y text-[13px]">
      <div className="flex items-center justify-between gap-2 py-2">
        默认模型
        <span className="inline-flex items-center gap-2 rounded-control border bg-card px-2 py-1">
          Atlas Pro
          <ChevronDown className="size-3" />
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 py-2">
        自动切换模型
        <Switch aria-label="自动切换模型" defaultChecked />
      </div>
    </div>
  ),
  section: (
    <div className="grid w-full gap-2 text-label">
      <div className="flex justify-between border-b pb-2 font-medium">
        最近活动<span className="text-caption text-primary">查看全部</span>
      </div>
      <span className="text-caption text-muted-foreground">刚刚更新了设计规范</span>
    </div>
  ),
};
