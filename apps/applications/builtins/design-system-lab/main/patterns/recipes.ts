import type { Pattern } from "./catalog";

// Small, standalone starting points. The interactive examples also simulate loading and error states.
const common = `import { useState } from "react";
import { Button } from "design-system/components/ui/button";

const items = [
  { id: 1, name: "产品设计规范", count: 128 },
  { id: 2, name: "用户访谈记录", count: 43 },
  { id: 3, name: "写作灵感", count: 27 },
];`;

export const recipes: Record<Pattern["id"], string> = {
  management: `import { CollectionPage } from "design-system/components/layout/collection-page";
import { DataTable } from "design-system/components/collection/data-table";
import { SelectionList } from "design-system/components/collection/selection-list";
import { SearchInput } from "design-system/components/search-input";
import { Empty } from "design-system/components/ui/empty";
import { useSelection } from "design-system/hooks/use-selection";
${common}

export function ManagementPage() {
  const [query, setQuery] = useState("");
  const rows = items.filter(item => item.name.includes(query.trim()));
  const selection = useSelection({ visibleKeys: rows.map(item => item.id) });
  const shared = {
    rows, selection, label: "知识库",
    rowKey: (row: typeof items[number]) => row.id,
    rowLabel: (row: typeof items[number]) => row.name,
  };
  return (
    <CollectionPage label="知识库" header={{ title: "知识库" }}
      search={<SearchInput label="搜索知识库" value={query} onChange={setQuery} />}
      selection={selection} status={"共 " + rows.length + " 项"}
      views={{
        table: <DataTable {...shared} columns={[
          { id: "name", title: "名称", cell: item => item.name },
          { id: "count", title: "文档数", align: "end", cell: item => item.count },
        ]} />,
        list: <SelectionList {...shared} renderItem={item => (
          <span>{item.name} · {item.count} 篇文档</span>
        )} />,
      }}>
      {!rows.length ? (
        <Empty title="没有匹配的知识库" description="试试其他关键词。"
          action={<Button variant="outline" onClick={() => setQuery("")}>清除搜索</Button>} />
      ) : null}
    </CollectionPage>
  );
}`,
  settings: `import { useState } from "react";
import { SettingsPage } from "design-system/components/layout/settings-page";
import { SettingsRow } from "design-system/components/settings-row";
import { Input } from "design-system/components/ui/input";
import { Switch } from "design-system/components/ui/switch";

export function PreferencesPage() {
  const [saved, setSaved] = useState({ name: "项目文档", digest: true });
  const [draft, setDraft] = useState(saved);
  const dirty = draft.name !== saved.name || draft.digest !== saved.digest;
  return (
    <SettingsPage header={{ title: "知识库设置", description: saved.name }}
      sections={[
        { id: "general", title: "基本信息", content: (
          <Input aria-label="知识库名称" value={draft.name}
            onChange={e => setDraft({ ...draft, name: e.target.value })} />
        ) },
        { id: "notifications", title: "消息通知", content: (
          <SettingsRow title="每日摘要">
            {control => <Switch {...control} checked={draft.digest}
              onCheckedChange={digest => setDraft({ ...draft, digest })} />}
          </SettingsRow>
        ) },
      ]}
      form={{
        label: "知识库设置", status: dirty ? "有未保存的修改" : "已保存",
        onSubmit: () => setSaved(draft), submitDisabled: !dirty || !draft.name.trim(),
        onCancel: () => setDraft(saved), cancelDisabled: !dirty, cancelLabel: "还原",
      }}
    />
  );
}`,
  detail: `import { useState } from "react";
import { Descriptions } from "design-system/components/descriptions";
import { InlineEdit } from "design-system/components/inline-edit";
import { PageLayout } from "design-system/components/layout/page-layout";
import { Section } from "design-system/components/layout/section";
import { PageHeader } from "design-system/components/page-header";

export function ResourceDetail() {
  const [note, setNote] = useState("团队共享的设计规范。");
  return (
    <PageLayout inset width="standard"
      header={<PageHeader variant="plain" title="产品设计规范" description="团队知识库" />}
      aside={
        <Section variant="panel" title="属性">
          <Descriptions layout="rows" items={[
            { label: "负责人", value: "林夏" },
            { label: "可见范围", value: "团队成员" },
          ]} />
        </Section>
      }>
      <Section variant="panel" title="概览">
        <InlineEdit label="简介" value={note} onSave={setNote} />
      </Section>
    </PageLayout>
  );
}`,
  files: `import { useState } from "react";
import { FilePreview } from "design-system/components/file-preview";
import { FileUpload } from "design-system/components/file-upload";
import { CollectionPage } from "design-system/components/layout/collection-page";
import { Stack } from "design-system/components/layout/stack";
import { SearchInput } from "design-system/components/search-input";

export function FileManager() {
  const [files, setFiles] = useState<File[]>([]);
  const [query, setQuery] = useState("");
  const rows = files.filter(file => file.name.includes(query.trim()));
  return (
    <CollectionPage label="文件" header={{ title: "文件管理", description: "仅本次预览可见" }}
      search={<SearchInput label="搜索文件" value={query} onChange={setQuery} />}
      surface="plain" status={"显示 " + rows.length + " / " + files.length + " 个文件"}>
      <Stack>
        <FileUpload multiple maxSize={10 * 1024 * 1024} onFiles={next => {
          setFiles([...next, ...files]);
          setQuery("");
        }} />
        {rows.map((file, index) => <FilePreview key={index} file={file} />)}
        {!!files.length && !rows.length && <p>没有匹配的文件</p>}
      </Stack>
    </CollectionPage>
  );
}`,
  split: `import { PageLayout } from "design-system/components/layout/page-layout";
import { PageHeader } from "design-system/components/page-header";
import { Form } from "design-system/components/form";
import { SplitView } from "design-system/components/layout/split-view";
import { Section } from "design-system/components/layout/section";
import { Input } from "design-system/components/ui/input";
import { ConfirmDialog } from "design-system/components/confirm-dialog";
${common}

export function SplitEditorPage() {
  const [rows, setRows] = useState(items);
  const [current, setCurrent] = useState(items[0]!);
  const [name, setName] = useState(current.name);
  const [pane, setPane] = useState<"master" | "detail">("master");
  const [leave, setLeave] = useState<(() => void) | null>(null);

  function request(action: () => void) {
    if (name === current.name) action();
    else setLeave(() => action);
  }
  function save() {
    const next = { ...current, name: name.trim() };
    setRows(rows.map(row => row.id === next.id ? next : row));
    setCurrent(next);
    setName(next.name);
  }

  const master = rows.map(row => (
    <Button key={row.id} variant={row.id === current.id ? "secondary" : "ghost"}
      className="w-full justify-start" onClick={() => request(() => {
        setCurrent(row);
        setName(row.name);
        setPane("detail");
      })}>
      {row.name}
    </Button>
  ));
  return (
    <PageLayout inset scroll="child" header={<PageHeader variant="plain" title="知识库" />}>
      <SplitView detailScroll="child" master={master} activePane={pane}
        onBack={() => request(() => setPane("master"))}>
        <Form label="知识库信息" className="h-full" onSubmit={save}
          submitDisabled={!name.trim() || name === current.name}
          status={name === current.name ? "已保存" : "有未保存的修改"}>
          <Section title={current.name}>
            <Input aria-label="名称" value={name} onChange={e => setName(e.target.value)} />
          </Section>
        </Form>
      </SplitView>
      <ConfirmDialog open={!!leave} title="放弃未保存的修改？" destructive
        description="放弃后，本次输入的内容将丢失。" confirmLabel="放弃修改"
        cancelLabel="继续编辑" onCancel={() => setLeave(null)}
        onConfirm={() => {
          setName(current.name);
          leave?.();
          setLeave(null);
        }} />
    </PageLayout>
  );
}`,
};
