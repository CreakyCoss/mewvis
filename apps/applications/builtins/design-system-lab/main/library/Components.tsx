import { useState, type ReactElement } from "react";
import { ArrowUpRight, ChevronRight, Code2, RotateCcw, SearchX } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { Toaster } from "design-system/components/ui/sonner";
import type { AppearanceMode } from "design-system/lib/appearance";
import type { NotebookModel } from "design-system/preview";
import { CopyValue } from "../ui";
import { NotebookControls } from "../Examples";
import { StudyDemo } from "../compositions/Compositions";
import { LibraryScene } from "../compositions/LibraryScene";
import type { LabNavigation } from "../useLabNavigation";
import { actions, actionThumbnails } from "./Actions";
import { forms, PickDate } from "./Forms";
import { navigationSamples } from "./Navigation";
import { dataSamples } from "./Data";
import { feedbackSamples } from "./Feedback";
import { overlays } from "./Overlays";
import { workbench } from "./Workbench";
import { layout } from "./Layout";
import { LibraryToolbar } from "./LibraryToolbar";
import type { GalleryItem, Sample } from "./catalog";

const previews = {
  ...actions,
  ...forms,
  ...navigationSamples,
  ...dataSamples,
  ...feedbackSamples,
  ...overlays,
  ...layout,
  ...workbench,
} satisfies Record<Sample["id"], ReactElement>;

const thumbnails: Partial<Record<Sample["id"], ReactElement>> = {
  ...actionThumbnails,
  calendar: <PickDate compact />,
};

function preview(item: GalleryItem, compact: boolean) {
  if ("hint" in item) return <StudyDemo id={item.id} compact={compact} />;
  return compact ? (thumbnails[item.id] ?? previews[item.id]) : previews[item.id];
}

function Example({ item, navigation }: { item: GalleryItem; navigation: LabNavigation }) {
  const { id, title, name, code } = item;
  const { view, detail, open } = navigation;
  const [version, setVersion] = useState(0);
  const study = "hint" in item ? item : null;
  const tab = detail && detail !== "scene" ? detail.tab : null;
  const list = view === "list";
  const codeLabel = "查看" + title + "代码";

  return (
    <article className="library-example" data-component={id} aria-label={title} data-study={study?.name}>
      {tab && (
        <div className="library-detail-heading">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-title font-semibold">{title}</h1>
            <code>{name}</code>
            {study && <span className="text-caption text-muted-foreground">交互草案</span>}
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
              {study?.scene && (
                <button
                  type="button"
                  className="app-control-focus"
                  aria-pressed={tab === "scene"}
                  onClick={() => open(item, "scene")}
                >
                  场景
                </button>
              )}
              <button
                type="button"
                className="app-control-focus"
                aria-label={"预览" + title}
                aria-pressed={tab === "preview"}
                onClick={() => open(item, "preview")}
              >
                {study?.scene ? "组件" : "预览"}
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
          {study && <p className="w-full text-label text-muted-foreground">{study.hint}</p>}
        </div>
      )}
      <div key={version} className="library-stage" inert={tab === "code" || tab === "scene"}>
        {preview(item, !tab)}
      </div>
      {study?.scene && tab && (
        <div key={"scene-" + version} hidden={tab !== "scene"}>
          <LibraryScene empty={id === "empty-state"} />
        </div>
      )}
      {tab === "code" && (
        <div className="library-source">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-caption text-muted-foreground">
              {study ? "TSX · 仅限设计系统应用内使用" : "TSX · 用法示例"}
            </span>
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
          <span>{study ? "相关组件" : "同类组件"}</span>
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

function LinkedScene() {
  const [version, setVersion] = useState(0);
  return (
    <section aria-label="联动预览" className="library-linked">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-title font-semibold">联动预览</h1>
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          onClick={() => setVersion((value) => value + 1)}
        >
          <RotateCcw aria-hidden />
          重置示例
        </Button>
      </div>
      <p className="mb-5 text-label text-muted-foreground">七个组合组件共用这份知识库示例数据。离开后自动重置。</p>
      <LibraryScene key={version} />
    </section>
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
      {detail === "scene" ? (
        <LinkedScene />
      ) : (
        <div className="library-grid" data-view={detail ? "detail" : view}>
          {items.map((entry) => (
            <Example key={entry.id} item={entry} navigation={navigation} />
          ))}
        </div>
      )}
      {!detail && !items.length && (
        <div className="grid justify-items-center gap-3 py-20 text-label">
          <SearchX aria-hidden className="size-7 text-muted-foreground" />
          <p>没有匹配的组件</p>
          <Button variant="outline" onClick={() => navigation.search("")}>
            清除筛选
          </Button>
        </div>
      )}
      {!detail && !searching && collection === "components" && !category && <NotebookControls model={model} />}
      <Toaster theme={mode} position="bottom-center" closeButton richColors duration={2400} />
    </div>
  );
}
