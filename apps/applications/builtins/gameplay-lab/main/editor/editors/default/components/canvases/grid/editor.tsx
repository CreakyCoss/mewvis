import { useMemo, useState, type CSSProperties } from "react";
import {
  descendants,
  number,
  position,
  string,
  type SceneNode,
} from "../../../../../core/scene/model";
import type {
  ComponentEditor,
  ComponentEditorProps,
} from "../../../../../core/components/types";
import { actor as actorDefinition } from "../../nodes/actor";
import "./styles.css";
import { inGrid } from "./definition";
import { routePreviews } from "./route-preview";

function GridEditor({
  node,
  selected,
  values,
  playback,
  select,
  drop,
  drag,
  iconFor,
}: ComponentEditorProps) {
  const [over, setOver] = useState<number | null>(null);
  const [previewKey, setPreviewKey] = useState<string>();
  const [inspected, setInspected] = useState<{
    run: NonNullable<ComponentEditorProps["playback"]>["run"];
    id: string;
  }>();
  const width = number(node.props, "width");
  const height = number(node.props, "height");
  const instructions = !select && string(node.props, "instructions");
  const placed = new Map<string, SceneNode[]>();
  const pathTiles = new Map<string, { route: SceneNode; step: number }>();
  const entries = descendants(node);
  const routes = entries.filter(({ type }) => type === "route");
  const selectedRoute =
    routes.find(
      ({ id, children }) =>
        id === selected || children.some(({ id }) => id === selected),
    ) ?? (routes.length === 1 ? routes[0] : undefined);
  const previews = useMemo(
    () => (playback ? routePreviews(playback.run, node, playback.actions) : []),
    [playback, node],
  );
  const controlKey = ({ nodeId, id }: { nodeId: string; id: string }) =>
    `${nodeId}:${id}`;
  const preview =
    previews.find(({ control }) => controlKey(control) === previewKey) ??
    previews[0];
  const arrival = playback?.run.events
    .filter(({ type, data }) => type === "arrived" && data?.gridId === node.id)
    .at(-1);
  const inspectedId =
    inspected?.run === playback?.run ? inspected?.id : arrival?.targetId;
  const inspection = entries.find(({ id }) => id === inspectedId);

  for (const item of entries) {
    if (item.type === "route") {
      item.children.forEach(({ id }, index) => {
        pathTiles.set(id, { route: item, step: index + 1 });
      });
      continue;
    }
    if (item.type !== "tile" && item.type !== "actor") continue;
    const props = values?.[item.id] ?? item.props;
    if (props.visible === false) continue;
    const { x, y } = position(props);
    const key = `${x},${y}`;
    const existing = placed.get(key) ?? [];
    existing.push(item);
    placed.set(key, existing);
  }

  return (
    <div
      className={select ? "grid-scroll" : "grid-scroll grid-preview"}
      style={{ "--rows": height } as CSSProperties}
    >
      <div className="grid-content">
        {instructions && <p className="grid-instructions">{instructions}</p>}
        {!!previews.length && (
          <div
            className="grid-landing-options"
            role="group"
            aria-label="落点预览"
          >
            <span>落点预览</span>
            {previews.map((option) => (
              <button
                key={controlKey(option.control)}
                type="button"
                className="button"
                aria-pressed={preview === option}
                onClick={() => setPreviewKey(controlKey(option.control))}
              >
                {option.control.label.split(" · ", 1)[0]}
              </button>
            ))}
          </div>
        )}
        <div className="map-wrap">
          <div
            className="map-axis"
            style={{ "--columns": width } as CSSProperties}
            aria-hidden="true"
          >
            {Array.from({ length: width }, (_, x) => (
              <span key={x}>{String(x + 1).padStart(2, "0")}</span>
            ))}
          </div>
          <div className="grid-layout">
            <div className="map-axis-y" aria-hidden="true">
              {Array.from({ length: height }, (_, y) => (
                <span key={y}>{String(y + 1).padStart(2, "0")}</span>
              ))}
            </div>
            <div
              className="map-grid"
              data-background={node.props.background}
              style={{ "--columns": width } as CSSProperties}
              aria-label={node.name}
            >
              {Array.from({ length: width * height }, (_, index) => {
                const point = {
                  x: index % width,
                  y: Math.floor(index / width),
                };
                const objects = placed.get(`${point.x},${point.y}`) ?? [];
                const tile = objects.find(({ type }) => type === "tile");
                const actor = objects.find(({ type }) => type === "actor");
                const top = actor ?? tile;
                const marker =
                  tile && (string(tile.props, "marker") || tile.name);
                const routeStep = tile && pathTiles.get(tile.id);
                const landing = tile && preview?.cells.get(tile.id);
                const ActorIcon =
                  actor &&
                  (iconFor?.(actor) ?? actorDefinition.icon(actor.props));
                const chosen = objects.some(
                  ({ id }) => id === (select ? selected : inspectedId),
                );
                const traits = [
                  "map-cell",
                  tile && `surface-${string(tile.props, "surface")}`,
                  routeStep && "on-route",
                  tile && tile.behaviors.length > 0 && "has-behavior",
                  chosen && "is-selected",
                  landing && "is-landing",
                  tile?.id && tile.id === arrival?.targetId && "just-arrived",
                  over === index && "is-drop-target",
                ]
                  .filter(Boolean)
                  .join(" ");
                const label = [
                  `第 ${point.y + 1} 行第 ${point.x + 1} 列`,
                  ...objects.map(({ name }) => name),
                  landing && `移动 ${landing.join("、")} 格可停靠`,
                ]
                  .filter(Boolean)
                  .join(" · ");
                const content = (
                  <>
                    {actor && ActorIcon && (
                      <span
                        className={`actor-icon figure-${string(actor.props, "figure")}`}
                        title={actor.name}
                      >
                        <ActorIcon size={21} strokeWidth={1.65} aria-hidden />
                      </span>
                    )}
                    {marker && !actor && (
                      <span className="tile-label">{marker}</span>
                    )}
                    {landing ? (
                      <span className="map-step" aria-hidden>
                        {landing.length === 1 ? landing[0] : "···"}
                      </span>
                    ) : (
                      !preview &&
                      routeStep &&
                      routeStep.route === selectedRoute && (
                        <span className="map-step" aria-hidden>
                          {routeStep.step}
                        </span>
                      )
                    )}
                  </>
                );
                if (!select && !top)
                  return (
                    <div key={index} className={traits} aria-label={label}>
                      {content}
                    </div>
                  );
                return (
                  <button
                    key={index}
                    type="button"
                    className={traits}
                    aria-label={label}
                    aria-pressed={chosen}
                    title={label}
                    draggable={!!top && !!drag}
                    onClick={() => {
                      if (select) select(top?.id ?? node.id);
                      else if (playback && top)
                        setInspected({
                          run: playback.run,
                          id: (tile ?? top).id,
                        });
                    }}
                    onDragStart={(event) =>
                      top && drag?.start(event.dataTransfer, { id: top.id })
                    }
                    onDragOver={(event) => {
                      if (!drag?.accepts(event.dataTransfer)) return;
                      event.preventDefault();
                      setOver(index);
                    }}
                    onDragLeave={() =>
                      setOver((current) => (current === index ? null : current))
                    }
                    onDrop={(event) => {
                      event.preventDefault();
                      setOver(null);
                      const item = drag?.read(event.dataTransfer);
                      if (item) drop?.(item, point);
                    }}
                  >
                    {content}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        {inspection && (
          <section className="grid-inspection" aria-label="地块详情">
            <strong>{inspection.name}</strong>
            {pathTiles.has(inspection.id) && (
              <small>
                {pathTiles.get(inspection.id)?.route.name} · 第{" "}
                {pathTiles.get(inspection.id)?.step} 站
              </small>
            )}
            {inspection.props.description && (
              <p>{inspection.props.description}</p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

const placedTypes = ["tile", "actor"];

export const gridEditor: ComponentEditor = {
  View: GridEditor,
  summary: ({ props }) =>
    `格子 · ${number(props, "width")} × ${number(props, "height")}`,
  hint: "拖入组件后可在右侧调整属性，或为节点配置规则。",
  previewValues(run, values) {
    return Object.fromEntries(
      Object.entries(values).map(([id, props]) => {
        const attribute = run.scene.attributes.find(
          ({ id }) => id === props.hideAtMinimum,
        );
        const hidden =
          attribute && run.state.numbers[id]?.[attribute.id] === attribute.min;
        return [id, hidden ? { ...props, visible: false } : props];
      }),
    );
  },
  placement: {
    supports: (_view, _parent, type) => placedTypes.includes(type),
    resolve(view, { x, y }) {
      if (typeof x !== "number" || typeof y !== "number") return;
      if (
        Number.isInteger(x) &&
        Number.isInteger(y) &&
        inGrid(view, { x, y })
      ) {
        return { x, y };
      }
    },
  },
  numberField(view, node, field) {
    if (
      node.id === view.id &&
      (field.key === "width" || field.key === "height")
    ) {
      const axis = field.key === "width" ? "x" : "y";
      return {
        min: Math.max(
          field.min,
          ...descendants(node).map(({ props }) => number(props, axis) + 1),
        ),
      };
    }
    if (
      placedTypes.includes(node.type) &&
      (field.key === "x" || field.key === "y")
    ) {
      return {
        max: number(view.props, field.key === "x" ? "width" : "height") - 1,
        offset: 1,
      };
    }
  },
};
