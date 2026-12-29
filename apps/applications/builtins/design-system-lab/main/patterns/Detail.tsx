import { useState } from "react";
import { ArrowDownAZ, BookOpen, Clock3, FileText, Star, Tag } from "lucide-react";
import { Descriptions } from "design-system/components/descriptions";
import { InlineEdit } from "design-system/components/inline-edit";
import { Grid } from "design-system/components/layout/grid";
import { PageLayout } from "design-system/components/layout/page-layout";
import { Section } from "design-system/components/layout/section";
import { Stack } from "design-system/components/layout/stack";
import { Toolbar } from "design-system/components/layout/toolbar";
import { LoadingOverlay } from "design-system/components/loading-overlay";
import { PageHeader } from "design-system/components/page-header";
import { Badge } from "design-system/components/ui/badge";
import { Button } from "design-system/components/ui/button";
import { Empty } from "design-system/components/ui/empty";
import { LibraryState } from "./LibraryParts";
import type { ScenarioProps } from "./catalog";

const documents = [
  { name: "基础色与语义色", date: "10 分钟前", pinned: true, category: "设计令牌" },
  { name: "搜索与筛选", date: "2 小时前", pinned: false, category: "交互指南" },
  { name: "表格与列表", date: "昨天", pinned: true, category: "组件规范" },
  { name: "分组设置", date: "3 天前", pinned: false, category: "页面范例" },
];

export function Detail({ scenario, recover }: ScenarioProps) {
  const [starred, setStarred] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [categories, setCategories] = useState(true);
  const [order, setOrder] = useState<"recent" | "name">("recent");
  const [note, setNote] = useState("设计令牌、组件用法与界面交互规范。");
  const rows = documents.filter((document) => !pinned || document.pinned);
  if (order === "name") rows.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
  const loading = scenario === "loading";
  const error = scenario === "error";
  return (
    <PageLayout
      inset
      width="standard"
      header={
        <PageHeader
          variant="plain"
          icon={<BookOpen aria-hidden />}
          title="产品设计规范"
          description="团队知识库"
          actions={
            <Button
              variant="outline"
              aria-pressed={starred}
              disabled={loading || error}
              onClick={() => setStarred(!starred)}
            >
              <Star aria-hidden fill={starred ? "currentColor" : "none"} />
              {starred ? "已收藏" : "收藏"}
            </Button>
          }
        />
      }
      aside={
        !error &&
        !loading && (
          <Section title="属性" variant="panel">
            <Descriptions
              layout="rows"
              items={[
                { label: "负责人", value: "林夏" },
                { label: "可见范围", value: "团队成员" },
                { label: "创建日期", value: "2025 年 9 月 12 日" },
                { label: "最近更新", value: "10 分钟前" },
              ]}
            />
          </Section>
        )
      }
    >
      {error ? (
        <LibraryState kind="error" onAction={recover} />
      ) : loading ? (
        <Empty title="正在加载详情" icon={<Clock3 />} />
      ) : (
        <Stack gap="inset">
          <Section variant="panel" title="概览">
            <InlineEdit
              label="知识库简介"
              value={note}
              maxLength={80}
              onSave={setNote}
              validate={(next) => (next ? undefined : "请填写知识库简介")}
            />
            <Grid columns={3} minColumnWidth="7rem" gap="sm">
              {[
                ["文档", 128],
                ["成员", 12],
                ["本周更新", 8],
              ].map(([title, count]) => (
                <Stack key={title} gap="xs" className="rounded-control bg-surface p-3">
                  <span className="text-caption text-muted-foreground">{title}</span>
                  <span className="text-title font-semibold tabular-nums">{count}</span>
                </Stack>
              ))}
            </Grid>
          </Section>
          <Section variant="panel" title="近期文档">
            <LoadingOverlay loading={scenario === "refreshing"} label="正在刷新文档">
              <Toolbar
                label="文档工具"
                actions={[
                  {
                    id: "recent",
                    label: "最近更新",
                    icon: <Clock3 />,
                    pressed: order === "recent",
                    onSelect: () => setOrder("recent"),
                  },
                  {
                    id: "name",
                    label: "按名称",
                    icon: <ArrowDownAZ />,
                    pressed: order === "name",
                    onSelect: () => setOrder("name"),
                  },
                  {
                    id: "pinned",
                    label: "仅看星标",
                    icon: <Star />,
                    pressed: pinned,
                    onSelect: () => setPinned(!pinned),
                  },
                ]}
                more={[
                  {
                    id: "category",
                    label: categories ? "隐藏分类" : "显示分类",
                    icon: <Tag />,
                    onSelect: () => setCategories(!categories),
                  },
                ]}
              />
              <ul className="mt-2 divide-y border-t" aria-label="近期文档">
                {rows.map((document) => (
                  <li key={document.name} className="flex min-w-0 flex-wrap items-center gap-2 py-3 text-label">
                    <span className="flex min-w-0 flex-1 basis-32 items-center gap-2 wrap-anywhere">
                      <FileText aria-hidden className="size-icon shrink-0 text-muted-foreground" />
                      {document.name}
                    </span>
                    {categories && <Badge variant="secondary">{document.category}</Badge>}
                    <span className="text-caption text-muted-foreground">{document.date}</span>
                  </li>
                ))}
              </ul>
            </LoadingOverlay>
          </Section>
        </Stack>
      )}
    </PageLayout>
  );
}
