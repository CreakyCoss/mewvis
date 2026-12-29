import { Fragment, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import { TriangleAlert } from "lucide-react";
import { aiSections, layoutSections, pageHeaderSample, switchSample, type Sample } from "design-system/catalog";
import { Pane } from "design-system/components/layout/pane";
import { Tool } from "design-system/components/ai-elements/tool";
import { TestResults } from "design-system/components/ai-elements/test-results";
import { Checkbox } from "design-system/components/ui/checkbox";
import { Label } from "design-system/components/ui/label";
import { CodeSample, GalleryTile, PageTitle, ResetExample, ViewPicker, type View } from "../Showcase";
import { controls, controlThumbnails } from "./Controls";
import { collections, collectionThumbnails } from "./Collections";
import type { LabNavigation } from "../useLabNavigation";
import { actions, actionThumbnails } from "./Actions";
import { forms, PickDate } from "./Forms";
import { navigationSamples } from "./Navigation";
import { dataSamples } from "./Data";
import { EmptyDemo, feedbackSamples } from "./Feedback";
import { overlays } from "./Overlays";
import { AutoSave, Header, workbench } from "./Workbench";
import { fileSamples } from "./Files";
import { desktopSamples } from "./Desktop";
import { surfaceSamples } from "./Surfaces";
import { layout } from "./Layout";
import { Regions } from "./Regions";
import { conversations, conversationThumbnails } from "./ai-elements/Conversation";
import { activity } from "./ai-elements/Activity";
import { resources } from "./ai-elements/Resources";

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
  pane: (
    <div className="grid w-full max-w-52 grid-cols-[2fr_1fr] divide-x overflow-hidden rounded-control border bg-card">
      <Pane className="grid gap-2">
        <div className="h-2 rounded-sm bg-primary/25" />
        <div className="h-9 rounded-sm bg-surface" />
      </Pane>
      <Pane className="bg-surface">
        <div className="h-full rounded-sm bg-primary/20" />
      </Pane>
    </div>
  ),
  tool: <Tool name="查询知识库" status="completed" defaultOpen={false} output="找到 3 篇文档。" />,
  "test-results": (
    <TestResults
      title="文档编辑器"
      defaultOpen={false}
      results={[
        { id: "create", name: "新建草稿", status: "completed" },
        { id: "save", name: "保存草稿", status: "failed" },
      ]}
    />
  ),
  "error-boundary": (
    <div className="grid justify-items-center gap-2 text-label">
      <TriangleAlert className="text-warning" />
      暂时无法显示此内容
    </div>
  ),
  "page-header": (
    <div className="flex items-center gap-2">
      <strong>应用管理</strong>
      <span className="browse-count">3</span>
    </div>
  ),
  calendar: <PickDate compact />,
  empty: <EmptyDemo compact />,
};

const headings = new Map<string, { title: string; description: string }>(
  [...layoutSections, ...aiSections].map(({ title, description, items }) => [items[0]!.id, { title, description }]),
);

function Thumbnail({ item, defer }: { item: Sample; defer: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(!defer);
  const visible = seen || !defer;
  useLayoutEffect(() => {
    const content = ref.current!;
    // Keep every card and its caption searchable. Mount costly interactive
    // demos only once their fixed-size preview approaches the viewport.
    if (!visible) {
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry?.isIntersecting) setSeen(true);
        },
        { root: content.closest("main"), rootMargin: "320px 0px" },
      );
      observer.observe(content.parentElement!);
      return () => observer.disconnect();
    }
    const resize = new ResizeObserver(([entry]) => {
      if (entry) content.style.scale = String(Math.min(1, 104 / entry.contentRect.height));
    });
    resize.observe(content);
    return () => resize.disconnect();
  }, [visible]);
  return (
    <div ref={ref} className="library-thumbnail">
      {visible && (thumbnails[item.id] ?? previews[item.id])}
    </div>
  );
}

export function ComponentGallery({
  items,
  open,
  sections = false,
}: {
  items: Sample[];
  open: LabNavigation["open"];
  sections?: boolean;
}) {
  return (
    <div className="library-grid" data-view="gallery">
      {items.map((item, index) => {
        const heading = sections && headings.get(item.id);
        return (
          <Fragment key={item.id}>
            {heading && (
              <div className="col-span-full grid gap-1 not-first:mt-4">
                <h2 className="text-body font-semibold">{heading.title}</h2>
                <p className="text-label text-muted-foreground">{heading.description}</p>
              </div>
            )}
            <GalleryTile id={item.id} title={item.title} name={item.name} open={() => open(item)}>
              <Thumbnail item={item} defer={index >= 12} />
            </GalleryTile>
          </Fragment>
        );
      })}
    </div>
  );
}

const options = { actions: "操作区", toolbar: "工具栏", disabled: "禁用" };
const defaults = { actions: true, toolbar: true, disabled: false };

export function ComponentDetail({ item }: { item: Sample }) {
  const { id, title, name } = item;
  const [view, setView] = useState<View>("preview");
  const [version, setVersion] = useState(0);
  const [flags, setFlags] = useState(defaults);
  const configurable: (keyof typeof options)[] =
    id === "page-header" ? ["actions", "toolbar"] : id === "switch" ? ["disabled"] : [];
  const preview =
    id === "page-header" ? (
      <Header actions={flags.actions} toolbar={flags.toolbar} />
    ) : id === "switch" ? (
      <AutoSave disabled={flags.disabled} />
    ) : (
      previews[id]
    );
  const { example } =
    id === "page-header" ? pageHeaderSample(flags) : id === "switch" ? switchSample(flags.disabled) : item;
  return (
    <div className="library-grid" data-view="detail">
      <article className="library-example" data-component={id} aria-label={title}>
        <PageTitle title={title} name={name}>
          <div className="flex items-center gap-2">
            {view === "preview" && (
              <ResetExample
                label={"重置" + title}
                onClick={() => {
                  setFlags(defaults);
                  setVersion((value) => value + 1);
                }}
              />
            )}
            <ViewPicker title={title} view={view} onChange={setView} />
          </div>
        </PageTitle>
        <p className="library-summary">{item.summary}</p>
        <div className="library-preview" inert={view === "code"}>
          <div key={version} className="library-stage">
            {preview}
          </div>
          {configurable.length > 0 && (
            <div className="library-options" role="group" aria-label="示例配置">
              {configurable.map((key) => (
                <Label key={key} className="app-touch-target cursor-pointer">
                  <Checkbox
                    checked={flags[key]}
                    onCheckedChange={(checked) => setFlags((prev) => ({ ...prev, [key]: checked === true }))}
                  />
                  {options[key]} <code>{key}</code>
                </Label>
              ))}
            </div>
          )}
        </div>
        {view === "code" ? (
          <CodeSample title={title} description={example.title} code={example.code} />
        ) : (
          <section className="library-advice">
            <h2>使用建议</h2>
            <ul>
              <li>{item.guidance}</li>
              <li>{item.avoidWhen}</li>
            </ul>
          </section>
        )}
      </article>
    </div>
  );
}
