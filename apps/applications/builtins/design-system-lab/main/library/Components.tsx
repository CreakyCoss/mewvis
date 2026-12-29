import { Fragment, useState, type ReactElement } from "react";
import { ArrowUpRight, ChevronRight, Code2, RotateCcw, SearchX } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { Empty } from "design-system/components/ui/empty";
import { Toaster } from "design-system/components/ui/sonner";
import type { AppearanceMode } from "design-system/lib/appearance";
import type { NotebookModel } from "design-system/preview";
import { CopyValue } from "../ui";
import { NotebookControls } from "../Examples";
import { controls, controlThumbnails } from "./Controls";
import { collections, collectionThumbnails } from "./Collections";
import { patterns } from "../patterns/catalog";
import type { LabNavigation } from "../useLabNavigation";
import { actions, actionThumbnails } from "./Actions";
import { forms, PickDate } from "./Forms";
import { navigationSamples } from "./Navigation";
import { dataSamples } from "./Data";
import { EmptyDemo, feedbackSamples } from "./Feedback";
import { overlays } from "./Overlays";
import { workbench } from "./Workbench";
import { fileSamples } from "./Files";
import { desktopSamples } from "./Desktop";
import { surfaceSamples } from "./Surfaces";
import { layout } from "./Layout";
import { Regions } from "./Regions";
import { conversations, conversationThumbnails } from "./ai-elements/Conversation";
import { activity } from "./ai-elements/Activity";
import { resources } from "./ai-elements/Resources";
import { LayoutLinks } from "./LayoutLinks";
import { LibraryToolbar } from "./LibraryToolbar";
import { aiSections, layoutSections, type Sample } from "./catalog";

const previews = {
  ...actions,
  ...controls,
  ...collections,
  ...forms,
  ...navigationSamples,
  ...dataSamples,
  ...feedbackSamples,
  ...overlays,
  ...layout,
  pane: <Regions />,
  ...conversations,
  ...activity,
  ...resources,
  ...surfaceSamples,
  ...desktopSamples,
  ...fileSamples,
  ...workbench,
} satisfies Record<Sample["id"], ReactElement>;

const thumbnails: Partial<Record<Sample["id"], ReactElement>> = {
  ...actionThumbnails,
  ...controlThumbnails,
  ...collectionThumbnails,
  ...conversationThumbnails,
  calendar: <PickDate compact />,
  empty: <EmptyDemo compact />,
};

const headings = new Map<string, { title: string; description: string }>(
  [...layoutSections, ...aiSections].map(({ title, description, items }) => [items[0]!.id, { title, description }]),
);

function Example({ item, navigation }: { item: Sample; navigation: LabNavigation }) {
  const { id, title, name, code } = item;
  const { view, detail, open } = navigation;
  const [version, setVersion] = useState(0);
  const tab = detail?.tab;
  const usages = patterns.filter((pattern) => pattern.components.some((component) => component === id));
  const list = view === "list";
  const codeLabel = "查看" + title + "代码";

  return (
    <article className="library-example" data-component={id} aria-label={title}>
      {tab && (
        <div className="library-detail-heading">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-title font-semibold">{title}</h1>
            <code>{name}</code>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="app-control-focus library-action"
              aria-label={"重置" + title}
              title="重置示例"
              onClick={() => setVersion((value) => value + 1)}
            >
              <RotateCcw aria-hidden />
            </button>
            <div className="library-tabs" role="group" aria-label="示例视图">
              <button
                type="button"
                className="app-control-focus"
                aria-label={"预览" + title}
                aria-pressed={tab === "preview"}
                onClick={() => open(item, "preview")}
              >
                预览
              </button>
              <button
                type="button"
                className="app-control-focus"
                aria-label={codeLabel}
                aria-pressed={tab === "code"}
                onClick={() => open(item, "code")}
              >
                代码
              </button>
            </div>
          </div>
          {item.hint && <p className="w-full text-label text-muted-foreground">{item.hint}</p>}
        </div>
      )}
      <div key={version} className="library-stage" inert={tab === "code"}>
        {tab ? previews[id] : (thumbnails[id] ?? previews[id])}
      </div>
      {tab === "code" && (
        <div className="library-source">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-caption text-muted-foreground">TSX · 用法示例</span>
            <CopyValue value={code} label={"复制" + title + "代码"} className="app-touch-target px-1 text-primary">
              复制
            </CopyValue>
          </div>
          <pre aria-label={title + "用法"} tabIndex={0} className="app-control-focus library-code">
            <code>{code}</code>
          </pre>
        </div>
      )}
      {tab && tab !== "code" && navigation.related.length > 0 && (
        <div className="library-related">
          <span>相关组件</span>
          {navigation.related.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => open(entry)}
              className="app-control-focus app-touch-target"
            >
              {entry.title}
              <ArrowUpRight aria-hidden className="size-icon-sm" />
            </button>
          ))}
        </div>
      )}
      {tab && usages.length > 0 && (
        <div className="library-related">
          <span>页面范例</span>
          {usages.map((pattern) => (
            <button
              key={pattern.id}
              type="button"
              className="app-control-focus app-touch-target"
              onClick={() => navigation.navigate("patterns", pattern.id)}
            >
              {pattern.title}
              <ArrowUpRight aria-hidden className="size-icon-sm" />
            </button>
          ))}
        </div>
      )}
      {!tab && (
        <>
          <button
            type="button"
            className="app-control-focus library-open"
            aria-label={"查看" + title + "详情"}
            data-open={id}
            onClick={() => open(item)}
          >
            <span className="font-semibold">{title}</span>
            <code>{name}</code>
            {!list && <ArrowUpRight aria-hidden className="ml-auto size-icon shrink-0" />}
          </button>
          {list && (
            <div className="library-links">
              <button
                type="button"
                className="app-control-focus library-action"
                aria-label={codeLabel}
                title={codeLabel}
                onClick={() => open(item, "code")}
              >
                <Code2 aria-hidden />
              </button>
              <button
                type="button"
                className="app-control-focus library-action"
                aria-label={"打开" + title}
                onClick={() => open(item)}
              >
                <ChevronRight aria-hidden />
              </button>
            </div>
          )}
        </>
      )}
    </article>
  );
}

export function Components({
  navigation,
  model,
  mode,
}: {
  navigation: LabNavigation;
  model: NotebookModel;
  mode: AppearanceMode;
}) {
  const { view, detail, item, results, collection, category, searching } = navigation;
  const items = item ? [item] : results;

  return (
    <div className="library">
      <LibraryToolbar navigation={navigation} />
      <div className="library-grid" data-view={detail ? "detail" : view}>
        {items.map((entry) => {
          const heading = !detail && !searching && category && headings.get(entry.id);
          return (
            <Fragment key={entry.id}>
              {heading && (
                <div className="col-span-full grid gap-1 not-first:mt-4">
                  <h2 className="text-body font-semibold">{heading.title}</h2>
                  <p className="text-label text-muted-foreground">{heading.description}</p>
                </div>
              )}
              <Example item={entry} navigation={navigation} />
            </Fragment>
          );
        })}
      </div>
      {!detail && !searching && category === "布局" && <LayoutLinks navigate={navigation.navigate} />}
      {!detail && !items.length && (
        <Empty
          className="py-20"
          title="没有匹配的组件"
          description="试试其他组件名称或用途。"
          icon={<SearchX />}
          action={
            <Button variant="outline" onClick={() => navigation.search("")}>
              清除筛选
            </Button>
          }
        />
      )}
      {!detail && !searching && collection === "components" && !category && <NotebookControls model={model} />}
      <Toaster theme={mode} position="bottom-center" closeButton richColors duration={2400} />
    </div>
  );
}
