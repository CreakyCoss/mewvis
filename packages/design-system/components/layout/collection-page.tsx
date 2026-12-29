import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { List, Table2 } from "lucide-react";
import { CollectionToolbar } from "../collection/collection-toolbar";
import type { Selection, SelectionKey } from "../../hooks/use-selection";
import { Button } from "../ui/button";
import { PageHeader, type PageHeaderProps } from "../page-header";
import { SegmentedControl } from "../segmented-control";
import { PageLayout, type PageLayoutProps } from "./page-layout";
import { StatusBar } from "./status-bar";

const modes = {
  table: (
    <>
      <Table2 aria-hidden className="size-icon" />
      <span className="sr-only">表格</span>
    </>
  ),
  list: (
    <>
      <List aria-hidden className="size-icon" />
      <span className="sr-only">列表</span>
    </>
  ),
};

type CollectionPageProps = Pick<PageLayoutProps, "className" | "width"> & {
  label: string;
  header: Omit<PageHeaderProps, "toolbar">;
  search?: ReactNode;
  filters?: ReactNode;
  toolbarActions?: ReactNode;
  /** The page owns the data and selection shared by both views. */
  views?: Record<keyof typeof modes, ReactNode> | undefined;
  /** Fixed content, or a temporary replacement such as a filtered empty state. */
  children?: ReactNode;
  busy?: boolean;
  status?: ReactNode;
  footerActions?: ReactNode;
  /** Replace the ordinary footer while rows are selected, including hidden selections. */
  selection?: Pick<Selection<SelectionKey>, "count" | "hiddenCount" | "clear"> | undefined;
  bulkActions?: ReactNode;
  surface?: "panel" | "plain";
};

export function CollectionPage({
  label,
  header,
  search,
  filters,
  toolbarActions,
  views,
  children,
  busy,
  status,
  footerActions,
  selection,
  bulkActions,
  surface = "panel",
  width = "full",
  className,
}: CollectionPageProps) {
  const frame = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  const [choice, setChoice] = useState<keyof typeof modes>();
  const view = choice ?? (narrow ? "list" : "table");
  const adaptive = views !== undefined;
  useLayoutEffect(() => {
    const node = frame.current;
    if (!node || !adaptive || choice) return;
    const update = () => setNarrow(node.clientWidth < 680);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [adaptive, choice]);

  const footer = selection?.count ? (
    <StatusBar
      actions={
        <>
          <Button type="button" variant="ghost" size="sm" onClick={selection.clear}>
            取消选择
          </Button>
          {bulkActions}
        </>
      }
    >
      <span>
        已选 {selection.count} 项{selection.hiddenCount > 0 && " · " + selection.hiddenCount + " 项未显示"}
      </span>
    </StatusBar>
  ) : (
    (status != null || footerActions) && <StatusBar actions={footerActions}>{status}</StatusBar>
  );
  const toolbar = (search || filters || toolbarActions || views) && (
    <CollectionToolbar
      aria-label={"筛选" + label}
      search={search}
      actions={
        views ? (
          <>
            {toolbarActions}
            <SegmentedControl
              label={label + "视图"}
              options={modes}
              value={view}
              onChange={setChoice}
              className="[&_label]:w-8 [&_label]:px-2"
            />
          </>
        ) : (
          toolbarActions
        )
      }
    >
      {filters}
    </CollectionToolbar>
  );
  return (
    <PageLayout
      inset
      ref={frame}
      className={className}
      width={width}
      header={<PageHeader variant="plain" {...header} toolbar={toolbar} />}
      footer={footer}
    >
      <div
        data-slot="collection-content"
        aria-busy={busy}
        className={surface === "panel" ? "min-w-0 overflow-hidden rounded-panel border bg-card" : "min-w-0"}
      >
        {children == null || typeof children === "boolean" ? views?.[view] : children}
      </div>
    </PageLayout>
  );
}
