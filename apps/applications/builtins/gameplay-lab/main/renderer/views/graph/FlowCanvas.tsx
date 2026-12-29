import { useId, useRef, useState, useEffect, type PointerEvent } from "react";
import { Minus, Plus, Scan, GripVertical } from "lucide-react";
import {
  isObject,
  type EntityId,
  type VisibleEntity,
  type Scene,
} from "../../../editor/protocol";
import { useFinish } from "../shared/Input";

type Point = { x: number; y: number };
type Item = VisibleEntity & Point & { choices: VisibleEntity[] };
type Props = {
  scene: Scene;
  flow: VisibleEntity;
  entities: VisibleEntity[];
  selected?: EntityId;
  select: (item: VisibleEntity) => void;
  move?: (item: VisibleEntity, x: number, y: number) => void;
};
const width = 192;
type Drag = {
  client: Point;
  start: Point;
  item?: Item;
  at: Point;
  pointer: number;
};
export function FlowCanvas({
  flow,
  entities,
  scene,
  selected,
  select,
  move,
}: Props) {
  const frame = useRef<HTMLDivElement>(null),
    arrow = useId();
  const active = useRef<Drag | undefined>(undefined);
  const [preview, paint] = useState<Drag>();
  const [scale, zoom] = useState(1),
    [origin, pan] = useState<Point>({ x: 0, y: 0 });
  const [automatic, fit] = useState(true);
  const [room, size] = useState({ width: 600, height: 500 });
  const positions = scene.authoring?.positions ?? [];
  const chapters = entities.filter((e) => e.parent === flow.id);
  const items: Item[] = chapters.map((e, i) => {
    const at = (preview?.item?.id === e.id ? preview.at : undefined) ??
      positions.find((p) => p.nodeId === e.id) ?? {
        x: 22 + (i % 3) * 254,
        y: 24 + Math.floor(i / 3) * 210,
      };
    return {
      ...e,
      x: at.x,
      y: at.y,
      choices: entities.filter((c) => c.parent === e.id),
    };
  });
  const left = Math.min(...items.map((p) => p.x), 0),
    top = Math.min(...items.map((p) => p.y), 0);
  const right = Math.max(...items.map((p) => p.x + width + 28), width + 40);
  const bottom = Math.max(
    ...items.map((p) => p.y + 104 + Math.min(3, p.choices.length) * 34),
    170,
  );
  const factor = automatic
    ? Math.min(
        1,
        Math.max(
          0.25,
          Math.min(room.width / (right - left), room.height / (bottom - top)),
        ),
      )
    : scale;
  const offset = automatic
    ? {
        x:
          Math.max(0, (room.width - (right - left) * factor) / 2) -
          left * factor,
        y:
          Math.max(0, (room.height - (bottom - top) * factor) / 2) -
          top * factor,
      }
    : origin;
  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect;
      size({ width, height });
    });
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);
  useFinish(() => (active.current ? "pending" : "settled"));
  function start(e: PointerEvent, item?: Item) {
    if (e.button !== 0 || active.current || (item && !move)) return;
    if ((e.target as HTMLElement).closest("button") && !item) return;
    const point = item ? { x: item.x, y: item.y } : offset;
    active.current = {
      at: point,
      start: point,
      client: { x: e.clientX, y: e.clientY },
      item,
      pointer: e.pointerId,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    zoom(factor);
    pan(offset);
    fit(false);
  }
  function dragging(e: PointerEvent) {
    const d = active.current;
    if (!d || d.pointer !== e.pointerId) return;
    const dx = e.clientX - d.client.x,
      dy = e.clientY - d.client.y;
    if (Math.hypot(dx, dy) < 4) return;
    const ratio = d.item ? factor : 1;
    d.at = {
      x: Math.round(d.start.x + dx / ratio),
      y: Math.round(d.start.y + dy / ratio),
    };
    if (!d.item) pan(d.at);
    else paint({ ...d });
  }
  function end(cancel = false) {
    const d = active.current;
    active.current = undefined;
    paint(undefined);
    if (!d) return;
    if (cancel) {
      if (!d.item) pan(d.start);
      return;
    }
    if (d.item && (d.at.x !== d.start.x || d.at.y !== d.start.y))
      move?.(d.item, d.at.x, d.at.y);
  }
  useEffect(() => {
    const cancel = () => end(true);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancel();
    };
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", key);
    };
  }, []);
  function changeScale(n: number) {
    const next = Math.min(2, Math.max(0.25, factor + n));
    const x = room.width / 2,
      y = room.height / 2;
    pan({
      x: x - ((x - offset.x) * next) / factor,
      y: y - ((y - offset.y) * next) / factor,
    });
    zoom(next);
    fit(false);
  }
  const entry = flow.props.entry;
  return (
    <section className="gs-flow">
      <div className="gs-flow-bar">
        <button onClick={() => select(flow)}>{flow.name}</button>
        <button
          className="gs-icon"
          aria-label="缩小"
          onClick={() => changeScale(-0.15)}
        >
          <Minus />
        </button>
        <small>{Math.round(factor * 100)}%</small>
        <button
          className="gs-icon"
          aria-label="放大"
          onClick={() => changeScale(0.15)}
        >
          <Plus />
        </button>
        <button
          className="gs-icon"
          aria-label="适应画布"
          onClick={() => fit(true)}
        >
          <Scan />
        </button>
      </div>
      <div
        className="gs-flow-space"
        ref={frame}
        onPointerDown={(e) => start(e)}
        onPointerMove={dragging}
        onPointerUp={() => end()}
        onPointerCancel={() => end(true)}
      >
        <div
          className="gs-flow-content"
          style={{
            transform:
              "translate(" +
              offset.x +
              "px," +
              offset.y +
              "px) scale(" +
              factor +
              ")",
          }}
        >
          <svg
            width={1}
            height={1}
            aria-hidden
            style={{
              overflow: "visible",
              position: "absolute",
              pointerEvents: "none",
            }}
          >
            <defs>
              <marker
                id={arrow}
                viewBox="0 0 10 10"
                refX={9}
                refY={5}
                markerWidth={6}
                markerHeight={6}
                orient="auto-start-reverse"
              >
                <path d="M0 0L10 5L0 10Z" fill="var(--r-accent)" />
              </marker>
            </defs>
            {items.flatMap((p) =>
              p.choices.map((c, i) => {
                const to = c.props.target,
                  dst = isObject(to) && items.find((x) => x.id === to.id);
                if (!dst) return null;
                const ahead = dst.x > p.x;
                const x = p.x + (ahead ? width : 0),
                  y = p.y + 76 + Math.min(2, i) * 32;
                const x2 = dst.x + (ahead ? 0 : width),
                  y2 = dst.y + 23;
                const delta =
                  (ahead ? 1 : -1) * Math.max(30, Math.abs(x2 - x) * 0.4);
                const lit =
                  c.id === selected || p.id === selected || dst.id === selected;
                return (
                  <path
                    key={c.id}
                    d={`M ${x} ${y} C ${x + delta} ${y} ${x2 - delta} ${y2} ${x2} ${y2}`}
                    fill="none"
                    stroke="var(--r-accent)"
                    strokeWidth={lit ? 3 : 1.8}
                    opacity={lit ? 0.96 : 0.37}
                    markerEnd={"url(#" + arrow + ")"}
                  />
                );
              }),
            )}
          </svg>
          {items.map((p) => (
            <div
              key={p.id}
              className="gs-chapter"
              data-active={
                p.id === selected || p.choices.some((c) => c.id === selected)
              }
              style={{ width, left: p.x, top: p.y }}
            >
              <button
                className="gs-grip"
                aria-label={"段落 " + p.name}
                title="拖动或按方向键调整布局"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  start(e, p);
                }}
                onClick={() => select(p)}
                onKeyDown={(e) => {
                  const dir: Record<string, number[]> = {
                    ArrowLeft: [-12, 0],
                    ArrowRight: [12, 0],
                    ArrowUp: [0, -12],
                    ArrowDown: [0, 12],
                  };
                  if (dir[e.key] && move) {
                    e.preventDefault();
                    const [dx, dy] = dir[e.key];
                    move(p, p.x + dx, p.y + dy);
                  }
                }}
              >
                <GripVertical />
                {isObject(entry) && entry.id === p.id ? "入口 · " : ""}
                {p.name}
              </button>
              <small>{String(p.props.body ?? "") || "未填写正文"}</small>
              <div
                className="gs-chapter-choices"
                onPointerDown={(e) => e.stopPropagation()}
              >
                {p.choices.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => select(c)}
                    aria-pressed={c.id === selected}
                  >
                    {String(c.props.caption ?? c.name)}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
