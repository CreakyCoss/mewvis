import { useState } from "react";
import { Plus } from "lucide-react";
import { ConfirmDialog } from "design-system/components/confirm-dialog";
import { SearchInput } from "design-system/components/search-input";
import { SegmentedControl } from "design-system/components/segmented-control";
import { SettingsRow } from "design-system/components/settings-row";
import { Button } from "design-system/components/ui/button";
import { Switch } from "design-system/components/ui/switch";
import { LibraryDialog } from "../patterns/LibraryFields";
import { examples } from "../patterns/libraries";

function SearchDemo({ compact = false }) {
  const [query, setQuery] = useState("");
  const projects = ["设计手册", "交互原型", "设计周报"];
  const matches = projects.filter((name) => name.includes(query.trim()));
  return (
    <div className="grid w-full max-w-80 gap-3">
      <SearchInput label={compact ? "搜索应用" : "搜索项目"} value={query} onChange={setQuery} />
      {!compact && (
        <p aria-live="polite" className="text-label text-muted-foreground">
          {matches.join("、") || "没有匹配的项目"}
        </p>
      )}
    </div>
  );
}

function SegmentDemo({ compact = false }) {
  const [selected, setSelected] = useState<"all" | "read" | "later">("all");
  const [small, setSmall] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const counts = { all: 18, read: 6, later: 12 };
  return (
    <div className="grid w-full max-w-80 justify-items-center gap-3">
      <SegmentedControl
        label="阅读状态"
        size={small ? "sm" : "default"}
        disabled={disabled}
        options={{ all: "全部", read: "已读", later: "未读" }}
        value={selected}
        onChange={setSelected}
      />
      {!compact && (
        <>
          <output className="text-caption text-muted-foreground">当前显示 {counts[selected]} 篇笔记</output>
          <div className="mt-2 flex flex-wrap justify-center gap-x-6 gap-y-3 text-label">
            <label className="flex cursor-pointer items-center gap-2">
              <Switch checked={small} onCheckedChange={setSmall} />
              紧凑尺寸
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <Switch checked={disabled} onCheckedChange={setDisabled} />
              禁用选择
            </label>
          </div>
        </>
      )}
    </div>
  );
}

function FormDemo({ compact = false }) {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState("");
  return (
    <div className="grid min-w-0 justify-items-center gap-1 text-center">
      <Button onClick={() => setOpen(true)}>
        <Plus aria-hidden />
        新建知识库
      </Button>
      {(!compact || created) && (
        <p role="status" className="text-caption wrap-anywhere text-muted-foreground">
          {created ? "已创建「" + created + "」" : "试试留空，或输入已有名称“写作灵感”"}
        </p>
      )}
      {open && (
        <LibraryDialog
          items={examples}
          onClose={() => setOpen(false)}
          onSave={(item) => {
            setCreated(item.name);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

function ConfirmDemo() {
  const [open, setOpen] = useState(false);
  const [removed, setRemoved] = useState(false);
  return (
    <>
      <Button
        variant={removed ? "outline" : "destructive"}
        onClick={() => (removed ? setRemoved(false) : setOpen(true))}
      >
        {removed ? "恢复项目" : "移除项目"}
      </Button>
      <ConfirmDialog
        open={open}
        title="移除项目？"
        description="将从当前列表移除该项目。可在示例中恢复。"
        confirmLabel="移除"
        destructive
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setRemoved(true);
          setOpen(false);
        }}
      />
    </>
  );
}

function SettingsDemo({ compact = false }) {
  const [sync, setSync] = useState(true);
  const [attachments, setAttachments] = useState(false);
  return (
    <div className={compact ? "w-full max-w-80" : "w-full max-w-lg divide-y"}>
      <SettingsRow title="自动同步" description="保存时同步笔记内容">
        {(control) => <Switch {...control} checked={sync} onCheckedChange={setSync} />}
      </SettingsRow>
      {!compact && (
        <SettingsRow title="同步附件" description={sync ? "包含图片与文档，可能增加传输流量" : "开启自动同步后可用"}>
          {(control) => (
            <Switch {...control} checked={sync && attachments} disabled={!sync} onCheckedChange={setAttachments} />
          )}
        </SettingsRow>
      )}
    </div>
  );
}

export const controls = {
  "search-input": <SearchDemo />,
  "segmented-control": <SegmentDemo />,
  "form-dialog": <FormDemo />,
  "confirm-dialog": <ConfirmDemo />,
  "settings-row": <SettingsDemo />,
};

export const controlThumbnails = {
  "search-input": <SearchDemo compact />,
  "segmented-control": <SegmentDemo compact />,
  "form-dialog": <FormDemo compact />,
  "settings-row": <SettingsDemo compact />,
};
