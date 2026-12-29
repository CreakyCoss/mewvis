import { useState } from "react";
import { DataTable } from "design-system/components/collection/data-table";
import { SelectionList } from "design-system/components/collection/selection-list";
import { PageLayout } from "design-system/components/layout/page-layout";
import { StatusBar } from "design-system/components/layout/status-bar";
import { Section } from "design-system/components/layout/section";
import { SplitView } from "design-system/components/layout/split-view";
import { PageHeader } from "design-system/components/page-header";
import { Button } from "design-system/components/ui/button";
import { Switch } from "design-system/components/ui/switch";
import { useSelection } from "design-system/hooks/use-selection";
import { Favorite, LibraryToolbar } from "../patterns/LibraryParts";
import { examples, initialSort, rowKey, rowLabel, sortLibraries, useLibraries } from "../patterns/libraries";

function ToolbarDemo() {
  const { rows, filters, setFilters } = useLibraries();
  return (
    <div className="grid w-full gap-3">
      <LibraryToolbar value={filters} onChange={setFilters} />
      <output className="text-caption text-muted-foreground">共 {rows.length} 个知识库</output>
    </div>
  );
}

function CollectionDemo({ list = false, compact = false }) {
  const library = useLibraries();
  const [sort, setSort] = useState(initialSort);
  const rows = sortLibraries(library.rows.slice(0, compact ? 2 : 4), sort);
  const selection = useSelection({ visibleKeys: rows.map(rowKey) });
  const shared = { rows, rowKey, rowLabel, selection, label: "知识库" };
  return (
    <div className="w-full min-w-0 overflow-hidden rounded-control border bg-card">
      {list ? (
        <SelectionList
          {...shared}
          renderItem={(item) => (
            <span className="truncate" title={item.name}>
              {item.name}
            </span>
          )}
          actions={(item) => <Favorite item={item} onClick={() => library.toggleFavorite(item.id)} />}
        />
      ) : (
        <DataTable
          {...shared}
          sort={sort}
          onSortChange={setSort}
          columns={[
            { id: "name", title: "名称", sortable: true, cell: (item) => item.name },
            { id: "documents", title: "文档数", align: "end", sortable: true, cell: (item) => item.documents },
          ]}
        />
      )}
      {!compact && (
        <output className="block border-t px-4 py-3 text-caption text-muted-foreground">
          已选 {selection.count} 项
        </output>
      )}
    </div>
  );
}

function PageDemo({ compact = false }) {
  return (
    <div className={(compact ? "h-56" : "h-96") + " w-full overflow-hidden rounded-control border bg-card"}>
      <PageLayout
        inset
        header={<PageHeader variant="plain" title="知识库" />}
        aside={
          !compact && (
            <Section variant="panel" title="属性">
              <p className="text-label">团队可见</p>
            </Section>
          )
        }
        footer={<StatusBar>共 {examples.length} 项</StatusBar>}
      >
        <ul className="divide-y text-label">
          {examples.map((item) => (
            <li key={item.id} className="py-3">
              {item.name}
            </li>
          ))}
        </ul>
      </PageLayout>
    </div>
  );
}

function SectionDemo() {
  const [enabled, setEnabled] = useState(true);
  return (
    <Section
      title="文档同步"
      className="w-full p-2"
      description="在已登录的设备间同步文档。"
      actions={<Switch aria-label="文档同步" checked={enabled} onCheckedChange={setEnabled} />}
    >
      <span className="border-t pt-3 text-caption text-muted-foreground">
        {enabled ? "每 15 分钟同步一次" : "已暂停同步"}
      </span>
    </Section>
  );
}

function SplitDemo() {
  const [current, setCurrent] = useState(examples[0]!);
  const [pane, setPane] = useState<"master" | "detail">("master");
  return (
    <SplitView
      className="h-44 w-full overflow-hidden rounded-control border bg-card"
      activePane={pane}
      onBack={() => setPane("master")}
      master={
        <div className="grid gap-1 p-2">
          {examples.slice(0, 3).map((item) => (
            <Button
              key={item.id}
              variant={item === current ? "secondary" : "ghost"}
              className="justify-start"
              onClick={() => {
                setCurrent(item);
                setPane("detail");
              }}
            >
              {item.name}
            </Button>
          ))}
        </div>
      }
    >
      <Section title={current.name} description={current.description} className="p-inset" />
    </SplitView>
  );
}

export const collections = {
  "collection-toolbar": <ToolbarDemo />,
  "data-table": <CollectionDemo />,
  "selection-list": <CollectionDemo list />,
  "page-layout": <PageDemo />,
  section: <SectionDemo />,
  "split-view": <SplitDemo />,
};

export const collectionThumbnails = {
  "data-table": <CollectionDemo compact />,
  "selection-list": <CollectionDemo list compact />,
  "page-layout": <PageDemo compact />,
};
