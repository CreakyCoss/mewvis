import { useState } from "react";
import { FileText, FolderOpen, LibraryBig } from "lucide-react";
import { Descriptions } from "design-system/components/descriptions";
import { Form } from "design-system/components/form";
import { CollectionPage } from "design-system/components/layout/collection-page";
import { Container } from "design-system/components/layout/container";
import { Grid } from "design-system/components/layout/grid";
import { SettingsPage } from "design-system/components/layout/settings-page";
import { Stack } from "design-system/components/layout/stack";
import { StatusBar } from "design-system/components/layout/status-bar";
import { SearchInput } from "design-system/components/search-input";
import { SettingsRow } from "design-system/components/settings-row";
import { Badge } from "design-system/components/ui/badge";
import { Button } from "design-system/components/ui/button";
import { Empty } from "design-system/components/ui/empty";
import { Input } from "design-system/components/ui/input";
import { Switch } from "design-system/components/ui/switch";

function CollectionExample({ compact = false }) {
  const [query, setQuery] = useState("");
  const rows = ["项目文档", "设计素材", "团队手册", "写作草稿"].filter((row) => row.includes(query.trim()));
  return (
    <div className={compact ? "h-64 w-full" : "h-96 w-full"}>
      <CollectionPage
        label="项目"
        header={{ title: "项目", icon: <FolderOpen /> }}
        search={<SearchInput label="搜索项目" value={query} onChange={setQuery} />}
        status={"共 " + rows.length + " 项"}
      >
        {rows.length ? (
          <ul className="divide-y">
            {rows.map((row) => (
              <li className="flex items-center gap-2 p-3 text-label" key={row}>
                <FileText aria-hidden className="size-icon text-muted-foreground" />
                {row}
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="没有匹配的项目" />
        )}
      </CollectionPage>
    </div>
  );
}

function SettingsExample({ compact = false }) {
  return (
    <div className={compact ? "h-64 w-full" : "h-96 w-full"}>
      <SettingsPage
        header={{ title: "偏好设置" }}
        sections={[
          { id: "general", title: "常规", content: <Input aria-label="名称" defaultValue="工作区" /> },
          {
            id: "notifications",
            title: "通知",
            content: <SettingsRow title="每日摘要">{(props) => <Switch {...props} defaultChecked />}</SettingsRow>,
          },
        ]}
      />
    </div>
  );
}

function FormExample() {
  const [saved, setSaved] = useState("项目笔记");
  const [title, setTitle] = useState(saved);
  return (
    <Form
      label="修改标题"
      className="w-full"
      status={!title.trim() ? "请填写标题" : title === saved ? "已保存" : "有未保存的修改"}
      onSubmit={() => setSaved(title)}
      submitDisabled={!title.trim() || saved === title}
      onCancel={() => setTitle(saved)}
      cancelDisabled={title === saved}
    >
      <label className="grid gap-2">
        标题
        <Input value={title} aria-invalid={!title.trim()} onChange={(e) => setTitle(e.target.value)} />
      </label>
    </Form>
  );
}

function StatusExample() {
  const [count, setCount] = useState(3);
  return (
    <StatusBar
      className="w-full"
      actions={
        <Button variant="outline" onClick={() => setCount(count ? 0 : 3)}>
          {count ? "取消选择" : "全选"}
        </Button>
      }
    >
      已选 {count} 项
    </StatusBar>
  );
}

export const surfaceSamples = {
  container: (
    <div className="w-full bg-primary-subtle">
      <Container width="readable" className="py-3">
        <div className="rounded-control border border-dashed border-primary/50 bg-card p-group text-label">
          居中正文，限制阅读宽度。
        </div>
      </Container>
    </div>
  ),
  stack: (
    <Stack className="w-full">
      <Stack direction="row" justify="between">
        <span className="flex items-center gap-2 text-label font-medium">
          <LibraryBig aria-hidden className="size-icon" />
          项目手册
        </span>
        <Badge variant="secondary">草稿</Badge>
      </Stack>
      <Stack direction="row">
        {["设计", "协作", "说明文档"].map((name) => (
          <Badge key={name} variant="outline">
            {name}
          </Badge>
        ))}
      </Stack>
    </Stack>
  ),
  grid: (
    <Grid className="w-full" columns={3} minColumnWidth="6rem" gap="sm">
      {["文档", "素材", "草稿"].map((name, index) => (
        <Stack key={name} gap="xs" className="rounded-control border bg-card p-3">
          <span className="text-caption text-muted-foreground">{name}</span>
          <span className="text-title font-semibold">{[128, 42, 7][index]}</span>
        </Stack>
      ))}
    </Grid>
  ),
  "status-bar": <StatusExample />,
  "collection-page": <CollectionExample />,
  "settings-page": <SettingsExample />,
  form: <FormExample />,
  descriptions: (
    <Descriptions
      className="w-full"
      items={[
        { label: "所有者", value: "林夏" },
        { label: "可见范围", value: "项目成员" },
        { label: "说明", value: "记录每周设计进展。", full: true },
      ]}
    />
  ),
};

export const surfaceThumbnails = {
  "collection-page": <CollectionExample compact />,
  "settings-page": <SettingsExample compact />,
};
