import {
  byId,
  isObject,
  type Node,
  type VisibleEntity,
  type Fields,
  type Scene,
} from "../../../editor/protocol";
import type { EditHost, EditSnapshot } from "../../contracts";
import type { ViewRegistry } from "../../registry";
import { useRef } from "react";
import { FlowCanvas } from "../graph/FlowCanvas";
import { feedback, useFinish, useFinishAll } from "./Input";
import { GridMap } from "../grid/Map";
import { resolve } from "./fields";
import { ViewBoundary } from "./Boundary";

function preview(snap: EditSnapshot, scene: Scene) {
  const list: VisibleEntity[] = [];
  const fields = (obj?: Fields) =>
    Object.fromEntries(
      Object.entries(obj ?? {}).map(([k, v]) => [
        k,
        resolve(v, snap.game, scene) ?? v,
      ]),
    );
  function add(n: Node, parent?: string) {
    list.push({
      id: n.id,
      parent,
      type: n.type,
      name: n.name,
      capabilities: snap
        .describe()
        .definitions.find((d) => d.kind === "component" && d.type === n.type)
        ?.provides,
      props: fields(n.props),
      attrs: Object.fromEntries(
        Object.entries(fields(n.initial)).filter(
          (v): v is [string, string | number | boolean] =>
            ["number", "string", "boolean"].includes(typeof v[1]),
        ),
      ),
      order: list.length,
      state: {},
    });
    n.children?.forEach((x) => add(x, n.id));
  }
  add(scene.root);
  for (const item of list) {
    const ref = item.props.startRoute;
    if (isObject(ref) && ref.ref === "node") {
      const first = list.find((other) => other.parent === ref.id);
      if (first) item.state = { x: first.props.x, y: first.props.y };
    }
  }
  return list;
}
export function SceneCanvas({
  host,
  snapshot,
  registry,
  advanced = false,
  notify,
}: {
  host: EditHost;
  snapshot: EditSnapshot;
  registry: ViewRegistry;
  advanced?: boolean;
  notify?: (s: string) => void;
}) {
  const { game, sceneId, target, assets } = snapshot;
  const dragging = useRef(false),
    finish = useFinishAll();
  useFinish(() => (dragging.current ? "pending" : "settled"));
  const scene = byId(game.scenes, sceneId)!,
    list = preview(snapshot, scene);
  const focus = (item: VisibleEntity) =>
    host.focus({ kind: "node", id: String(item.id), sceneId });
  const regions = list
    .map((item) => ({
      item,
      view: registry.resolve({
        slot: "canvas",
        type: item.type,
        capabilities: item.capabilities,
      }),
    }))
    .filter(
      ({ view }) =>
        view === "map-canvas" ||
        view === "flow-canvas" ||
        view === "ambiguous" ||
        registry.widget("canvas", view),
    );
  const fallback =
    list.length === 1 ? (
      <section className="gs-empty-canvas">
        <h2>从空白场景开始</h2>
        <p>先放置地图、流程或容器，再为其中的对象添加规则。</p>
        <button
          className="gs-primary"
          onClick={() =>
            host.reveal("advanced", {
              kind: "node",
              id: scene.root.id,
              sceneId,
            })
          }
        >
          选择场景根节点
        </button>
      </section>
    ) : (
      <div className="gs-outline">
        {list.map((item) => (
          <button key={item.id} onClick={() => focus(item)}>
            {item.name}
          </button>
        ))}
      </div>
    );
  return (
    <div className="gs-scene-canvas">
      {!regions.length
        ? fallback
        : regions.map(({ item, view }) => {
            const Custom = registry.widget("canvas", view);
            return (
              <ViewBoundary key={item.id + ":" + view} fallback={fallback}>
                {Custom ? (
                  <Custom
                    host={host}
                    snapshot={snapshot}
                    entity={item}
                    entities={list}
                    select={focus}
                    advanced={advanced}
                  />
                ) : view === "ambiguous" ? (
                  <button onClick={() => focus(item)}>
                    {item.name} · 存在多个画布，查看通用属性
                  </button>
                ) : view === "map-canvas" ? (
                  <GridMap
                    map={item}
                    assets={assets}
                    entities={list}
                    selected={target.kind === "node" ? target.id : undefined}
                    select={focus}
                    dragChanged={(v) => {
                      dragging.current = v;
                    }}
                    move={
                      advanced && !snapshot.readOnly
                        ? (piece, x, y) => {
                            if (!finish()) return;
                            const result = host.submit(snapshot.stamp, {
                              type: "batch",
                              commands: [
                                {
                                  type: "setProperty",
                                  nodeId: String(piece.id),
                                  sceneId,
                                  key: "x",
                                  value: x,
                                },
                                {
                                  type: "setProperty",
                                  nodeId: String(piece.id),
                                  sceneId,
                                  key: "y",
                                  value: y,
                                },
                              ],
                            });
                            notify?.(feedback(result));
                          }
                        : undefined
                    }
                  />
                ) : advanced ? (
                  <FlowCanvas
                    scene={scene}
                    flow={item}
                    entities={list}
                    select={focus}
                    selected={target.kind === "node" ? target.id : undefined}
                    move={
                      snapshot.readOnly
                        ? undefined
                        : (p, x, y) => {
                            if (!finish()) return;
                            notify?.(
                              feedback(
                                host.submit(snapshot.stamp, {
                                  type: "setLayout",
                                  sceneId,
                                  nodeId: String(p.id),
                                  x,
                                  y,
                                }),
                              ),
                            );
                          }
                    }
                  />
                ) : (
                  <div className="gs-flow-preview">
                    {list
                      .filter((p) => p.parent === item.id)
                      .map((p) => (
                        <div className="gs-flow-node" key={p.id}>
                          <button
                            onClick={() => focus(p)}
                            aria-pressed={target.id === p.id}
                          >
                            {p.name}
                          </button>
                          <p>{String(p.props.body ?? "")}</p>
                          {list
                            .filter((c) => c.parent === p.id)
                            .map((c) => {
                              const link = c.props.target,
                                dest =
                                  isObject(link) &&
                                  list.find((x) => x.id === link.id);
                              return (
                                <button
                                  key={c.id}
                                  onClick={() => focus(c)}
                                  aria-pressed={target.id === c.id}
                                >
                                  {String(c.props.caption ?? c.name)} →{" "}
                                  {dest ? dest.name : "未连接"}
                                </button>
                              );
                            })}
                        </div>
                      ))}
                  </div>
                )}
              </ViewBoundary>
            );
          })}
    </div>
  );
}
