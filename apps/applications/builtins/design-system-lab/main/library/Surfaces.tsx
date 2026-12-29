import { useState } from "react";
import { FileText, LibraryBig } from "lucide-react";
import { Descriptions } from "design-system/components/descriptions";
import { Form } from "design-system/components/form";
import { Flex } from "design-system/components/layout/flex";
import { Container } from "design-system/components/layout/container";
import { Grid } from "design-system/components/layout/grid";
import { SettingsSection } from "design-system/components/layout/settings-section";
import { Stack } from "design-system/components/layout/stack";
import { StatusBar } from "design-system/components/layout/status-bar";
import { SettingsRow } from "design-system/components/settings-row";
import { Badge } from "design-system/components/ui/badge";
import { Button } from "design-system/components/ui/button";
import { Input } from "design-system/components/ui/input";
import { Switch } from "design-system/components/ui/switch";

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
  flex: (
    <Flex align="center" gap="sm" className="w-full px-1 text-label">
      <FileText aria-hidden className="size-icon shrink-0 text-primary" />
      <span className="min-w-0 flex-1 truncate">每周会议记录.md</span>
      <span className="shrink-0 text-caption text-muted-foreground">12 KB</span>
    </Flex>
  ),
  "settings-section": (
    <SettingsSection title="同步偏好" className="w-full">
      <SettingsRow title="自动同步文档">{(control) => <Switch {...control} defaultChecked />}</SettingsRow>
      <SettingsRow title="设备名称" layout="responsive">
        {(control) => <Input {...control} defaultValue="工作电脑" />}
      </SettingsRow>
    </SettingsSection>
  ),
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
