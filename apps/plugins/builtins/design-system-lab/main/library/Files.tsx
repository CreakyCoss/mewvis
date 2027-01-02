import { useState } from "react";
import { FileText } from "lucide-react";
import { Tree } from "design-system/components/collection/tree";
import { VirtualList } from "design-system/components/collection/virtual-list";
import { FilePreview } from "design-system/components/file-preview";
import { FileUpload } from "design-system/components/file-upload";
import { TreeSelect } from "design-system/components/tree-select";
import { folders } from "../patterns/Files";

function FolderExample({ picker = false }) {
  const [value, setValue] = useState("design");
  const props = { nodes: folders, label: "目标目录", value, onChange: setValue };
  return picker ? <TreeSelect {...props} /> : <Tree {...props} className="w-full rounded-panel border bg-card" />;
}

function FileExample() {
  const [file, setFile] = useState<File>();
  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-3">
      <FileUpload accept=".md,.txt,.png,.jpg,.jpeg" maxSize={5 * 1024 * 1024} onFiles={(files) => setFile(files[0])} />
      {file && <FilePreview file={file} />}
    </div>
  );
}

function PreviewExample() {
  const [file] = useState(
    () => new File(["本周任务\n\n整理项目文件，更新文档目录。"], "项目手册.txt", { type: "text/plain" }),
  );
  return <FilePreview file={file} className="w-full" />;
}

function LargeList() {
  const [rows] = useState(() => Array.from({ length: 10000 }, (_, index) => index + 1));
  return (
    <VirtualList
      label="全部记录"
      rows={rows}
      rowKey={(id) => id}
      itemHeight={44}
      className="h-48 w-full rounded-panel border bg-card"
      renderItem={(id) => (
        <div className="flex h-full min-w-0 items-center gap-2 border-b px-3 text-label">
          <FileText aria-hidden className="size-icon shrink-0 text-muted-foreground" />
          <span className="truncate">文档 {id}</span>
          <span className="ms-auto text-caption text-muted-foreground tabular-nums">
            {id} / {rows.length}
          </span>
        </div>
      )}
    />
  );
}

export const fileSamples = {
  tree: <FolderExample />,
  "tree-select": <FolderExample picker />,
  "virtual-list": <LargeList />,
  "file-upload": <FileExample />,
  "file-preview": <PreviewExample />,
};
