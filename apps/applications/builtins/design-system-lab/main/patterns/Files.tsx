import { useRef, useState } from "react";
import { FileText, Folder, Plus, Trash2 } from "lucide-react";
import { DataTable } from "design-system/components/collection/data-table";
import { SelectionList } from "design-system/components/collection/selection-list";
import type { TreeNode } from "design-system/components/collection/tree";
import { ConfirmDialog } from "design-system/components/confirm-dialog";
import { FilePreview } from "design-system/components/file-preview";
import { FileUpload } from "design-system/components/file-upload";
import { FormDialog } from "design-system/components/form-dialog";
import { CollectionPage } from "design-system/components/layout/collection-page";
import { SearchInput } from "design-system/components/search-input";
import { TreeSelect } from "design-system/components/tree-select";
import { Button } from "design-system/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "design-system/components/ui/dialog";
import { Empty } from "design-system/components/ui/empty";
import { Spinner } from "design-system/components/ui/spinner";
import { useSelection } from "design-system/hooks/use-selection";
import { formatFileSize } from "design-system/lib/files";
import { treePath } from "design-system/lib/tree";
import { LibraryState } from "./LibraryParts";
import type { ScenarioProps } from "./catalog";

export const folders: TreeNode[] = [
  {
    id: "project",
    label: "项目资料",
    icon: <Folder />,
    children: [
      { id: "design", label: "设计", icon: <Folder /> },
      { id: "research", label: "调研", icon: <Folder /> },
    ],
  },
  { id: "personal", label: "个人文档", icon: <Folder /> },
];
const scopes: TreeNode[] = [{ id: "all", label: "全部目录" }, ...folders];
type Entry = { id: number; file: File; folder: string };

function samples(): Entry[] {
  return [
    {
      id: 1,
      folder: "design",
      file: new File(["# 设计评审\n\n- 对齐页面标题和主要操作\n- 检查窄屏下的内容顺序"], "设计评审.md", {
        type: "text/markdown",
      }),
    },
    {
      id: 2,
      folder: "research",
      file: new File(["日期,方式,人数\n周一,访谈,3\n周三,问卷,12"], "调研计划.csv", { type: "text/csv" }),
    },
    {
      id: 3,
      folder: "personal",
      file: new File(["整理目录，归档本月设计记录。"], "待办清单.txt", { type: "text/plain" }),
    },
  ];
}

function FileLink({ entry }: { entry: Entry }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="app-control-focus app-touch-target flex min-h-control pointer-coarse:min-h-(--touch-target) w-full min-w-0 items-center gap-2 rounded-control text-start hover:text-primary"
          aria-label={"预览" + entry.file.name}
        >
          <FileText aria-hidden className="size-icon shrink-0 text-muted-foreground" />
          <span className="truncate" title={entry.file.name}>
            {entry.file.name}
          </span>
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>文件预览</DialogTitle>
        <DialogDescription>
          {treePath(folders, entry.folder)
            .map((node) => node.label)
            .join(" / ")}
        </DialogDescription>
        <FilePreview file={entry.file} />
      </DialogContent>
    </Dialog>
  );
}

export function Files({ scenario, recover }: ScenarioProps) {
  const [items, setItems] = useState<Entry[]>(() => (scenario === "empty" ? [] : samples()));
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState("all");
  const [staged, setStaged] = useState<File[] | null>(null);
  const [removing, setRemoving] = useState(false);
  const nextId = useRef(4);
  const add = useRef<HTMLButtonElement>(null);
  const rows = items.filter(
    (entry) =>
      (folder === "all" || treePath(folders, entry.folder).some((node) => node.id === folder)) &&
      entry.file.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const selection = useSelection({ visibleKeys: rows.map((entry) => entry.id) });
  const shared = {
    label: "文件",
    rows,
    rowKey: (entry: Entry) => entry.id,
    rowLabel: (entry: Entry) => entry.file.name,
    selection,
  };
  const count = selection.visible.length;
  const ready = scenario !== "loading" && scenario !== "error";
  const destination = folder === "all" ? "personal" : folder;
  const folderLabel = (entry: Entry) => treePath(folders, entry.folder).at(-1)?.label;
  const create = (
    <Button ref={add} onClick={() => setStaged([])}>
      <Plus aria-hidden />
      添加文件
    </Button>
  );
  return (
    <>
      <CollectionPage
        label="文件"
        header={{
          title: "文件管理",
          description: "仅在当前预览中保留文件",
          actions: ready && items.length > 0 && create,
        }}
        search={ready && !!items.length && <SearchInput label="搜索文件" value={query} onChange={setQuery} />}
        filters={
          ready && !!items.length && <TreeSelect label="筛选目录" nodes={scopes} value={folder} onChange={setFolder} />
        }
        busy={scenario === "loading"}
        status={ready && items.length ? "显示 " + rows.length + " / " + items.length + " 个文件" : null}
        selection={ready ? selection : undefined}
        bulkActions={
          <Button size="sm" variant="destructive" disabled={!count} onClick={() => setRemoving(true)}>
            <Trash2 aria-hidden />
            {count ? "移除 " + count + " 项" : "移除可见项"}
          </Button>
        }
        views={
          ready && items.length
            ? {
                table: (
                  <DataTable
                    {...shared}
                    className="min-w-[31rem] table-fixed"
                    columns={[
                      { id: "name", title: "文件名", cell: (entry) => <FileLink entry={entry} /> },
                      { id: "folder", title: "目录", className: "w-28", cell: folderLabel },
                      {
                        id: "size",
                        title: "大小",
                        className: "w-24",
                        align: "end",
                        cell: (entry) => formatFileSize(entry.file.size),
                      },
                    ]}
                  />
                ),
                list: (
                  <SelectionList
                    {...shared}
                    renderItem={(entry) => (
                      <>
                        <FileLink entry={entry} />
                        <span className="text-caption text-muted-foreground">
                          {folderLabel(entry)} · {formatFileSize(entry.file.size)}
                        </span>
                      </>
                    )}
                  />
                ),
              }
            : undefined
        }
      >
        {scenario === "error" ? (
          <LibraryState kind="error" onAction={recover} />
        ) : scenario === "loading" ? (
          <Empty icon={<Spinner aria-hidden />} title="正在加载文件" />
        ) : !items.length ? (
          <Empty title="还没有文件" description="选择本地文件体验预览，原文件不会被修改。" action={create} />
        ) : !rows.length ? (
          <Empty
            title="没有匹配的文件"
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setQuery("");
                  setFolder("all");
                }}
              >
                重置筛选
              </Button>
            }
          />
        ) : null}
      </CollectionPage>
      {staged && (
        <FormDialog
          open
          title="添加文件"
          description={"添加到「" + treePath(folders, destination).at(-1)?.label + "」，不会上传到服务器。"}
          submitLabel="添加"
          submitDisabled={!staged.length}
          returnFocusRef={add}
          onRequestClose={() => setStaged(null)}
          onSubmit={() => {
            const added = staged.map((file) => ({ id: nextId.current++, folder: destination, file }));
            setItems((current) => [...added, ...current]);
            setQuery("");
            setStaged(null);
          }}
        >
          <FileUpload multiple maxSize={10 * 1024 * 1024} onFiles={setStaged} />
          {!!staged.length && (
            <ul aria-label="待添加文件" className="grid min-w-0 gap-1">
              {staged.map((file, index) => (
                <li key={index} className="truncate">
                  {file.name} · {formatFileSize(file.size)}
                </li>
              ))}
            </ul>
          )}
        </FormDialog>
      )}
      <ConfirmDialog
        open={removing}
        title={"移除 " + count + " 个文件？"}
        description="只移除可见的选中项，不会删除本地原文件。"
        confirmLabel="确认移除"
        destructive
        returnFocusRef={add}
        onCancel={() => setRemoving(false)}
        onConfirm={() => {
          const ids = new Set(selection.visible);
          setItems((current) => current.filter((entry) => !ids.has(entry.id)));
          selection.selectVisible(false);
          setRemoving(false);
        }}
      />
    </>
  );
}
