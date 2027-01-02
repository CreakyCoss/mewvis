import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import {
  ArrowRight,
  Columns2,
  Grid2X2,
  LayoutList,
  List,
  PanelTop,
  Scan,
  Search,
  SquareDashed,
  Table2,
  TextCursorInput,
  ToggleRight,
  PanelsTopLeft,
  SlidersHorizontal,
  ListTree,
  FormInput,
  type LucideIcon,
} from "lucide-react";
import { findSample, type ComponentId } from "design-system/catalog";
import type { Pattern } from "./catalog";
import type { View } from "../Showcase";

// Focus on the parts that explain each layout. The same page may render different
// slots on a phone, in a filtered list, or in a simulated loading/empty state.
const parts = {
  "page-header": PanelTop,
  "search-input": Search,
  "selection-list": List,
  "data-table": Table2,
  "settings-row": SlidersHorizontal,
  "segmented-control": PanelsTopLeft,
  "split-view": Columns2,
  grid: Grid2X2,
  switch: ToggleRight,
  input: TextCursorInput,
  descriptions: LayoutList,
  form: FormInput,
  tree: ListTree,
  empty: SquareDashed,
} satisfies Partial<Record<ComponentId, LucideIcon>>;
type Part = keyof typeof parts;
const primary: Record<Pattern["id"], Part> = {
  applications: "switch",
  agents: "grid",
  appearance: "segmented-control",
  models: "switch",
  management: "data-table",
  split: "split-view",
  settings: "grid",
  detail: "descriptions",
  files: "data-table",
};

const selector = (id: Part) => {
  if (id === "selection-list") return '[data-slot="selection-list"],[data-slot="data-list"]';
  if (id === "data-table") return '[data-slot="table"]';
  return '[data-slot="' + id + '"]';
};

export function Inspector({
  pattern,
  view,
  inspect,
  children,
}: {
  pattern: Pattern;
  view: View;
  inspect: () => void;
  children: ReactNode;
}) {
  const frame = useRef<HTMLElement>(null);
  const [selected, select] = useState<Part>(primary[pattern.id]);
  const [available, setAvailable] = useState<Part[]>([]);
  const inspecting = view === "inspect";
  const active = available.includes(selected)
    ? selected
    : (available.find((part) => part === "selection-list" || part === "split-view") ?? available[0]);
  const item = active && findSample(active);

  useLayoutEffect(() => {
    if (view === "code") return;
    const container = frame.current!;
    const candidates = (pattern.components as readonly ComponentId[]).filter((id): id is Part =>
      Object.hasOwn(parts, id),
    );
    const refresh = () => {
      const visible = candidates.filter((id) =>
        Array.from(container.querySelectorAll(selector(id))).some((node) => node.getClientRects().length > 0),
      );
      setAvailable((prev) => (prev.join() === visible.join() ? prev : visible));
    };
    refresh();
    const changes = new MutationObserver(refresh);
    const resize = new ResizeObserver(refresh);
    changes.observe(container, { childList: true, subtree: true });
    resize.observe(container);
    return () => {
      changes.disconnect();
      resize.disconnect();
    };
  }, [pattern, view]);

  useLayoutEffect(() => {
    if (!inspecting || !active) return;
    const container = frame.current!;
    const highlight = () => {
      container.querySelectorAll(selector(active)).forEach((node) => node.setAttribute("data-inspected", ""));
    };
    highlight();
    const changes = new MutationObserver(highlight);
    changes.observe(container, { childList: true, subtree: true });
    return () => {
      changes.disconnect();
      container.querySelectorAll("[data-inspected]").forEach((node) => node.removeAttribute("data-inspected"));
    };
  }, [inspecting, active]);

  const locate = (id: Part) => {
    select(id);
    const nodes = frame.current?.querySelectorAll(selector(id));
    if (nodes)
      Array.from(nodes)
        .find((node) => node.getClientRects().length)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  // The preview stays mounted and inert. A click chooses the innermost visible
  // element at that point without toggling a switch or changing the draft.
  const pick = (event: MouseEvent) => {
    const { clientX, clientY } = event;
    let hit: Element | undefined;
    let part: Part | undefined;
    for (const id of available) {
      for (const node of frame.current!.querySelectorAll(selector(id))) {
        const rect = node.getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX < rect.right &&
          clientY >= rect.top &&
          clientY < rect.bottom &&
          (!hit || hit.contains(node))
        ) {
          hit = node;
          part = id;
        }
      }
    }
    if (part) select(part);
  };

  return (
    <div className="pattern-preview" hidden={view === "code"}>
      <div className="pattern-stage" onClick={inspecting ? pick : undefined} data-inspecting={inspecting || undefined}>
        <section ref={frame} className="pattern-frame" aria-label={pattern.title + "预览"} inert={inspecting}>
          {children}
        </section>
      </div>
      {inspecting ? (
        <>
          <div className="pattern-parts" role="group" aria-label="选择要定位的组件">
            <span>
              <Scan aria-hidden />
              定位组件
            </span>
            {available.map((id) => {
              const Icon = parts[id];
              return (
                <button
                  key={id}
                  type="button"
                  className="app-control-focus app-touch-target"
                  aria-pressed={active === id}
                  onClick={() => locate(id)}
                >
                  <Icon aria-hidden />
                  {findSample(id)?.title}
                </button>
              );
            })}
          </div>
          <section className="pattern-insight" aria-live="polite">
            {item ? (
              <>
                <div className="flex flex-wrap items-baseline gap-2">
                  <h2>{item.title}</h2>
                  <code>{item.name}</code>
                </div>
                <p>
                  {item.summary}
                  {item.guidance}
                </p>
              </>
            ) : (
              <p>当前状态没有可定位的组件。</p>
            )}
          </section>
        </>
      ) : (
        <div className="pattern-caption">
          <span>
            {pattern.scene}
            {available.length > 0 && " · " + available.map((id) => findSample(id)?.title).join("、")}
          </span>
          <button type="button" className="lab-link app-control-focus" onClick={inspect}>
            定位组件 <ArrowRight aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
