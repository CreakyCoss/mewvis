import type { Pattern } from "./catalog";

// Small, standalone starting points. The interactive examples also simulate loading and error states.
const common = `import { useState } from "react";
import { Button } from "design-system/components/ui/button";

const items = [
  { id: 1, name: "产品设计规范", count: 128 },
  { id: 2, name: "用户访谈记录", count: 43 },
  { id: 3, name: "写作灵感", count: 27 },
];`;

const page = `import { useState } from "react";
import { Page } from "design-system/components/layout/page-layout";
import { PageHeader } from "design-system/components/page-header";`;

const browse = `${page}
import { Toolbar } from "design-system/components/layout/toolbar";
import { SearchInput } from "design-system/components/search-input";`;

export const recipes: Record<Pattern["id"], string> = {
  applications: `${browse}
import { DataList } from "design-system/components/collection/selection-list";
import { Switch } from "design-system/components/ui/switch";

export const Applications = () => {
  const [apps, setApps] = useState([
    { id: 1, name: "知识库", enabled: true },
    { id: 2, name: "应用工坊", enabled: false },
  ]);
  const [query, setQuery] = useState("");
  const rows = apps.filter(app => app.name.includes(query.trim()));
  const toolbar = (
    <Toolbar label="应用筛选" end={
      <SearchInput label="搜索应用" value={query} onChange={setQuery} />
    }>
      已安装 {apps.length}
    </Toolbar>
  );
  return (
    <Page header={<PageHeader variant="plain" title="应用管理" toolbar={toolbar} />}>
      <DataList label="已安装应用" rows={rows} rowKey={app => app.id}
        renderItem={app => app.name}
        actions={app => (
          <Switch aria-label={"启用" + app.name} checked={app.enabled}
            onCheckedChange={enabled => setApps(apps.map(item =>
              item.id === app.id ? { ...item, enabled } : item
            ))} />
        )} />
      {!rows.length && <p role="status">没有匹配的应用</p>}
    </Page>
  );
};`,
  agents: `${browse}
import { Grid } from "design-system/components/layout/grid";
import { Card } from "design-system/components/ui/card";

const agents = [
  { name: "写作搭档", group: "创作" },
  { name: "代码审查员", group: "研发" },
  { name: "资料研究员", group: "学习" },
];

export const Agents = () => {
  const [query, setQuery] = useState("");
  const matches = agents.filter(agent => agent.name.includes(query.trim()));
  return (
    <Page header={
      <PageHeader variant="plain" title="智能体" toolbar={
        <Toolbar label="智能体筛选" end={
          <SearchInput label="搜索智能体" value={query} onChange={setQuery} />
        }>
          全部 {agents.length}
        </Toolbar>
      } />
    }>
      <Grid columns={3} minColumnWidth="14rem" stretch={false}>
        {matches.map(agent => (
          <Card className="gap-2 p-group" key={agent.name}>
            <h3>{agent.name}</h3>
            <span className="text-muted-foreground">{agent.group}</span>
          </Card>
        ))}
      </Grid>
      {!matches.length && <p role="status">没有匹配的智能体</p>}
    </Page>
  );
};`,
  appearance: `${page}
import { SettingsSection } from "design-system/components/layout/settings-section";
import { Stack } from "design-system/components/layout/stack";
import { SettingsRow } from "design-system/components/settings-row";
import { SegmentedControl } from "design-system/components/segmented-control";
import { Divider } from "design-system/components/ui/separator";

export const Appearance = () => {
  const [mode, setMode] = useState<"system" | "light" | "dark">("system");
  const [font, setFont] = useState(15);
  return (
    <Page width="readable" header={<PageHeader variant="plain" title="外观" />}>
      <Stack gap="inset">
        <SettingsSection title="显示">
          <SettingsRow title="模式" layout="responsive">
            {control => <SegmentedControl {...control} label="模式" value={mode}
              options={{ system: "系统", light: "浅色", dark: "深色" }} onChange={setMode} />}
          </SettingsRow>
        </SettingsSection>
        <Divider />
        <SettingsSection title="文字与布局">
          <SettingsRow title="正文字号" description={font + " px"} layout="responsive">
            {control => <input {...control} type="range" min={14} max={18}
              value={font} onChange={e => setFont(e.target.valueAsNumber)} />}
          </SettingsRow>
        </SettingsSection>
      </Stack>
    </Page>
  );
};`,
  models: `${page}
import { SplitView, Master, Detail } from "design-system/components/layout/split-view";
import { Button } from "design-system/components/ui/button";
import { Input } from "design-system/components/ui/input";

export const Models = () => {
  const [rows, setRows] = useState([
    { name: "OpenAI", url: "https://api.openai.com/v1" },
    { name: "Ollama", url: "http://localhost:11434" },
  ]);
  const [current, setCurrent] = useState(0);
  const [pane, setPane] = useState<"master" | "detail">("master");
  return (
    <Page scroll="child" header={<PageHeader variant="plain" title="模型设置" />}>
      <SplitView size="compact" activePane={pane} onBack={() => setPane("master")}>
        <Master label="服务商" className="pe-2">
          {rows.map((row, index) => (
            <Button key={row.name} className="w-full justify-start"
              variant={current === index ? "secondary" : "ghost"}
              onClick={() => { setCurrent(index); setPane("detail"); }}>
              {row.name}
            </Button>
          ))}
        </Master>
        <Detail label="服务商详情" className="p-group">
          <label>
            {rows[current]!.name} 接口地址
            <Input value={rows[current]!.url} onChange={e => {
              const url = e.target.value;
              setRows(rows.map((row, i) => i === current ? { ...row, url } : row));
            }} />
          </label>
        </Detail>
      </SplitView>
    </Page>
  );
};`,
  management: `${browse}
import { DataTable } from "design-system/components/collection/data-table";
import { StatusBar } from "design-system/components/layout/status-bar";
import { Button } from "design-system/components/ui/button";
import { useSelection } from "design-system/hooks/use-selection";

const items = [{ id: 1, name: "产品设计规范" }, { id: 2, name: "访谈记录" }];

export const ManagementPage = () => {
  const [query, setQuery] = useState("");
  const rows = items.filter(item => item.name.includes(query.trim()));
  const selection = useSelection({ visibleKeys: rows.map(item => item.id) });
  return (
    <Page header={
      <PageHeader title="知识库管理" variant="plain" toolbar={
        <Toolbar label="筛选知识库">
          <SearchInput label="搜索知识库" value={query} onChange={setQuery} />
        </Toolbar>
      } />}
      footer={selection.count > 0 && (
        <StatusBar actions={<Button onClick={selection.clear}>取消选择</Button>}>
          已选 {selection.count} 项，当前隐藏 {selection.hiddenCount} 项
        </StatusBar>
      )}>
      <DataTable label="知识库" rows={rows} selection={selection}
        rowKey={row => row.id} rowLabel={row => row.name}
        columns={[{ id: "name", title: "名称", cell: row => row.name }]} />
    </Page>
  );
};`,
  settings: `${page}
import { Tabs, TabsList, TabsContent, TabsTrigger } from "design-system/components/ui/tabs";
import { SettingsRow } from "design-system/components/settings-row";
import { Input } from "design-system/components/ui/input";
import { Switch } from "design-system/components/ui/switch";

export const PreferencesPage = () => {
  const [name, setName] = useState("项目文档");
  const [digest, setDigest] = useState(true);
  return (
    <Page header={<PageHeader variant="plain" title="知识库设置" />}>
      <Tabs defaultValue="general">
        <TabsList aria-label="设置分组">
          <TabsTrigger value="general">基本信息</TabsTrigger>
          <TabsTrigger value="digest">消息通知</TabsTrigger>
        </TabsList>
        <TabsContent value="general">
          <Input aria-label="知识库名称" value={name} onChange={e => setName(e.target.value)} />
        </TabsContent>
        <TabsContent value="digest">
          <SettingsRow title="每日摘要">
            {control => <Switch {...control} checked={digest} onCheckedChange={setDigest} />}
          </SettingsRow>
        </TabsContent>
      </Tabs>
    </Page>
  );
};`,
  detail: `import { useState } from "react";
import { Descriptions } from "design-system/components/descriptions";
import { InlineEdit } from "design-system/components/inline-edit";
import { Page } from "design-system/components/layout/page-layout";
import { Section } from "design-system/components/layout/section";
import { PageHeader } from "design-system/components/page-header";

export const ResourceDetail = () => {
  const [note, setNote] = useState("团队共享的设计规范。");
  return (
    <Page width="standard"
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
    </Page>
  );
};`,
  files: `import { useState } from "react";
import { FilePreview } from "design-system/components/file-preview";
import { FileUpload } from "design-system/components/file-upload";
import { Page } from "design-system/components/layout/page-layout";
import { PageHeader } from "design-system/components/page-header";
import { Stack } from "design-system/components/layout/stack";
import { SearchInput } from "design-system/components/search-input";

export const FileManager = () => {
  const [files, setFiles] = useState<File[]>([]);
  const [query, setQuery] = useState("");
  const rows = files.filter(file => file.name.includes(query.trim()));
  return (
    <Page header={<PageHeader title="文件管理" variant="plain"
      toolbar={<SearchInput label="搜索文件" value={query} onChange={setQuery} />} />}>
      <Stack>
        <FileUpload multiple maxSize={10 * 1024 * 1024} onFiles={next => {
          setFiles([...next, ...files]);
          setQuery("");
        }} />
        {rows.map((file, index) => <FilePreview key={index} file={file} />)}
        {!!files.length && !rows.length && <p>没有匹配的文件</p>}
      </Stack>
    </Page>
  );
};`,
  split: `import { Page } from "design-system/components/layout/page-layout";
import { PageHeader } from "design-system/components/page-header";
import { Form } from "design-system/components/form";
import { SplitView } from "design-system/components/layout/split-view";
import { Section } from "design-system/components/layout/section";
import { Input } from "design-system/components/ui/input";
import { ConfirmDialog } from "design-system/components/confirm-dialog";
${common}

export const SplitEditorPage = () => {
  const [rows, setRows] = useState(items);
  const [current, setCurrent] = useState(items[0]!);
  const [name, setName] = useState(current.name);
  const [pane, setPane] = useState<"master" | "detail">("master");
  const [leave, setLeave] = useState<(() => void) | null>(null);

  const request = (action: () => void) => {
    if (name === current.name) action();
    else setLeave(() => action);
  };
  const save = () => {
    const next = { ...current, name: name.trim() };
    setRows(rows.map(row => row.id === next.id ? next : row));
    setCurrent(next);
    setName(next.name);
  };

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
    <Page scroll="child" header={<PageHeader variant="plain" title="知识库" />}>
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
    </Page>
  );
};`,
};
