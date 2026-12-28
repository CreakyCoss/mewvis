import { useId, useRef, useState, type ReactElement } from "react";
import { Code2, Eye, RotateCcw, Search, SearchX, X } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { Input } from "design-system/components/ui/input";
import { NativeSelect, NativeSelectOption } from "design-system/components/ui/native-select";
import { Toaster } from "design-system/components/ui/sonner";
import type { AppearanceMode } from "design-system/lib/appearance";
import type { NotebookModel } from "design-system/preview";
import { CopyValue } from "../ui";
import { NotebookControls } from "../Examples";
import { actions } from "./Actions";
import { forms } from "./Forms";
import { navigationSamples } from "./Navigation";
import { dataSamples } from "./Data";
import { feedbackSamples } from "./Feedback";
import { overlays } from "./Overlays";
import { workbench } from "./Workbench";
import { layout } from "./Layout";
import { filterSamples, groups, samples, type Sample } from "./catalog";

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

function Example({ sample }: { sample: Sample }) {
  const { id, title, name, code } = sample;
  const [viewCode, setViewCode] = useState(false);
  const [version, setVersion] = useState(0);
  const label = useId();
  const toggleLabel = (viewCode ? "预览" : "查看") + title + (viewCode ? "" : "代码");
  return (
    <article className="library-example" data-component={id} aria-labelledby={label}>
      <div className="library-example-bar">
        <h3 className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-label font-medium" id={label}>
          {title}
          <code className="text-caption font-normal break-all text-muted-foreground">{name}</code>
        </h3>
        <div className="flex shrink-0 items-center gap-0.5">
          {viewCode ? (
            <CopyValue value={code} label={"复制" + title + "代码"} className="app-touch-target px-1 text-primary">
              复制
            </CopyValue>
          ) : (
            <button
              type="button"
              className="app-control-focus library-action"
              aria-label={"重置" + title}
              title="重置示例"
              onClick={() => setVersion((value) => value + 1)}
            >
              <RotateCcw aria-hidden />
            </button>
          )}
          <button
            type="button"
            className="app-control-focus library-action"
            title={toggleLabel}
            aria-label={toggleLabel}
            onClick={() => setViewCode(!viewCode)}
          >
            {viewCode ? <Eye aria-hidden /> : <Code2 aria-hidden />}
          </button>
        </div>
      </div>
      <div key={version} className="library-stage" inert={viewCode}>
        {previews[id]}
      </div>
      {viewCode && (
        <pre aria-label={title + "用法"} tabIndex={0} className="app-control-focus library-code">
          <code>{code}</code>
        </pre>
      )}
    </article>
  );
}

export function Components({ model, mode }: { model: NotebookModel; mode: AppearanceMode }) {
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const matches = filterSamples(category, query);
  const count = matches.reduce((sum, group) => sum + group.items.length, 0);

  function update(nextCategory: string, nextQuery: string) {
    setCategory(nextCategory);
    setQuery(nextQuery);
    input.current?.closest("main")?.scrollTo(0, 0);
  }

  const categories = ["", ...groups.map((group) => group.title)];
  return (
    <div className="library">
      <div className="library-toolbar">
        <div className="relative min-w-0">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-icon -translate-y-1/2 text-muted-foreground"
          />
          <Input
            ref={input}
            className="bg-background px-9"
            aria-label="搜索组件"
            placeholder="搜索组件名或用途"
            autoComplete="off"
            value={query}
            onChange={(event) => update(category, event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && query && !event.nativeEvent.isComposing) {
                event.preventDefault();
                update(category, "");
              }
            }}
          />
          {query && (
            <button
              type="button"
              aria-label="清空组件搜索"
              className="app-control-focus library-action absolute top-1/2 right-0 -translate-y-1/2"
              onClick={() => {
                update(category, "");
                input.current?.focus();
              }}
            >
              <X aria-hidden />
            </button>
          )}
        </div>
        <div className="library-filters" role="group" aria-label="组件分类">
          {categories.map((name) => (
            <button
              type="button"
              key={name}
              className="app-control-focus"
              aria-pressed={category === name}
              onClick={() => update(name, query)}
            >
              {name || "全部"}
            </button>
          ))}
        </div>
        <div className="library-select">
          <NativeSelect aria-label="组件分类" value={category} onChange={(event) => update(event.target.value, query)}>
            {categories.map((name) => (
              <NativeSelectOption key={name} value={name}>
                {name || "全部分类"}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <span role="status" className="library-count text-caption tabular-nums text-muted-foreground">
          {count === samples.length ? count : count + " / " + samples.length} 项
        </span>
      </div>
      {matches.map((group) => (
        <section className="library-section" key={group.title} aria-label={group.title}>
          <h2 className="mb-3 flex items-center gap-2 text-body font-semibold">
            {group.title}
            <span className="text-caption font-normal tabular-nums text-muted-foreground">{group.items.length}</span>
          </h2>
          <div className="library-grid">
            {group.items.map((sample) => (
              <Example key={sample.id} sample={sample} />
            ))}
          </div>
        </section>
      ))}
      {count === 0 && (
        <div className="grid justify-items-center gap-3 py-20 text-label">
          <SearchX aria-hidden className="size-7 text-muted-foreground" />
          <p>没有匹配的组件</p>
          <Button
            variant="outline"
            onClick={() => {
              update("", "");
              input.current?.focus();
            }}
          >
            清除筛选
          </Button>
        </div>
      )}
      {!category && !query.trim() && <NotebookControls model={model} />}
      <Toaster theme={mode} position="bottom-center" closeButton richColors duration={2400} />
    </div>
  );
}
