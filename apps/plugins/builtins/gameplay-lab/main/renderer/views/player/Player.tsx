import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowRight, CheckCircle2, Flag, MapPin } from "lucide-react";
import type {
  Command,
  EntityId,
  Identity,
  Projection,
  VisibleEntity,
} from "../../../editor/protocol";
import type { PlayerProps, PlayHost, PlaySnapshot } from "../../contracts";
import { playerRegions, type ViewRegistry } from "../../registry";
import { GridMap } from "../grid/Map";
import { Passage } from "../graph/Passage";
import { ViewBoundary } from "../shared/Boundary";

function stats(
  entries: Record<string, string | number | boolean>,
  labels: Record<string, string>,
) {
  return (
    <dl className="gs-stats">
      {Object.entries(entries).map(([key, value]) => (
        <div key={key}>
          <dt>{labels[key] ?? key}</dt>
          <dd>{typeof value === "boolean" ? (value ? "是" : "否") : value}</dd>
        </div>
      ))}
    </dl>
  );
}
function overview(e: VisibleEntity, p: Projection) {
  const attrs = Object.keys(e.attrs);
  return (
    <section className="gs-data" key={typeof e.id + ":" + e.id}>
      <h3>{e.name}</h3>
      {attrs.length > 0 && stats(e.attrs, p.labels)}
      {!!e.props.body && <p>{String(e.props.body)}</p>}
      {e.state.x !== undefined && (
        <small>
          第 {Number(e.state.x) + 1} 列 · 第 {Number(e.state.y) + 1} 行
        </small>
      )}
    </section>
  );
}
function TextRegion({
  projection: p,
  region,
}: {
  projection: Projection;
  region: VisibleEntity;
}) {
  const ids = new Set<EntityId>([region.id]);
  const visible = p.entities.filter((e) => {
    if (e.parent !== undefined && ids.has(e.parent)) ids.add(e.id);
    return ids.has(e.id);
  });
  return (
    <div className="gs-region-text">{visible.map((e) => overview(e, p))}</div>
  );
}
function commandId(command: Command) {
  const { owner, prototypeId, ruleId } = command.input;
  return JSON.stringify([owner, prototypeId, ruleId]);
}
export function Controls({
  host,
  state,
  selected,
}: {
  host: PlayHost;
  state: PlaySnapshot;
  selected?: EntityId;
}) {
  const [pending, setChoice] = useState<{
    command: Command;
    targets: Identity[];
    candidates: Identity[];
  }>();
  const [problem, setProblem] = useState("");
  const { commands, projection: p } = state;
  function run(command: Command, targets?: Identity[]) {
    const result = host.send(
      targets ? { ...command.input, targets } : command.input,
    );
    setProblem(result.reason ?? "");
    setChoice(undefined);
  }
  const live =
    pending &&
    commands.find(
      (c) =>
        c.manual && !c.disabled && commandId(c) === commandId(pending.command),
    );
  const options = live && state.options(live.input);
  const choice =
    pending &&
    live &&
    options &&
    JSON.stringify(options.candidates) === JSON.stringify(pending.candidates)
      ? { ...pending, command: live }
      : undefined;
  return (
    <section className="gs-control-group" aria-label="可用操作">
      {choice && options ? (
        <>
          <h3>{choice.command.label}</h3>
          <p>
            选择{" "}
            {options.min === options.max
              ? options.min
              : options.min + "–" + options.max}{" "}
            个目标
          </p>
          {options.candidates.map((t) => {
            const selected = choice.targets.some((x) => x.id === t.id);
            const entity = p.entities.find((e) => e.id === t.id);
            return (
              <button
                key={t.kind + t.id}
                aria-pressed={selected}
                disabled={!selected && choice.targets.length >= options.max}
                onClick={() => {
                  setChoice({
                    ...choice,
                    targets: selected
                      ? choice.targets.filter((x) => x.id !== t.id)
                      : [...choice.targets, t],
                  });
                }}
              >
                {entity?.name} · {t.id}
              </button>
            );
          })}
          <button
            className="gs-primary"
            disabled={choice.targets.length < options.min}
            onClick={() => run(choice.command, choice.targets)}
          >
            确认选择
          </button>
          <button onClick={() => setChoice(undefined)}>取消</button>
        </>
      ) : (
        commands.map((command) => (
          <button
            type="button"
            className="gs-command"
            data-selected={command.input.owner.id === selected || undefined}
            key={commandId(command)}
            disabled={!!command.disabled}
            onClick={() => {
              if (command.manual)
                setChoice({
                  command,
                  targets: [],
                  candidates: state.options(command.input).candidates,
                });
              else run(command);
            }}
          >
            <span>
              {command.label}
              {command.disabled && <small>{command.disabled}</small>}
            </span>
            {!command.disabled && <ArrowRight size={17} />}
          </button>
        ))
      )}
      {!commands.length && !p.result && <p>目前没有可用操作。</p>}
      {problem && <p role="alert">{problem}</p>}
    </section>
  );
}
export function Player({
  host,
  textOnly,
  inline,
  onFocusEntity,
  registry,
}: PlayerProps & { registry: ViewRegistry }) {
  const state = useSyncExternalStore(host.subscribe, host.read, host.read);
  const { projection: p, assets } = state;
  const sceneKey = JSON.stringify([p.runId, p.sceneId, p.generation]);
  const [selected, select] = useState<{ sceneKey: string; id: EntityId }>();
  const picked = selected?.sceneKey === sceneKey ? selected.id : undefined;
  const object = p.entities.find((e) => e.id === picked);
  const regions = playerRegions(registry, p.entities);
  const root = p.entities.find((e) => e.parent === undefined);
  const inspect = (item: VisibleEntity) => select({ sceneKey, id: item.id });
  const instructions = regions.find((r) => r.entity.props.instructions)?.entity
    .props.instructions;
  const activePlayers = p.entities.filter(
    (x) =>
      Object.keys(x.attrs).length > 0 &&
      x.prototypeId === undefined &&
      (textOnly || x.props.compact !== true),
  );
  const latest = state.reports;
  const single = !textOnly && regions.length === 1 ? regions[0] : undefined;
  const standard =
    single && !registry.widget("player", single.view) ? single : undefined;
  const story = standard?.view === "story" ? standard.entity : undefined;
  const map = standard?.view === "map" ? standard.entity : undefined;
  const oneRoute =
    map &&
    p.entities.filter((e) => e.parent === map.id && e.type === "grid.route")
      .length === 1;
  const travelers = oneRoute
    ? p.entities.filter(
        (e) => e.parent === map.id && e.type === "grid.actor" && e.state.route,
      )
    : [];
  const traveler = travelers.length === 1 ? travelers[0] : undefined;
  const tile =
    traveler &&
    p.entities.find(
      (e) =>
        e.type === "grid.tile" &&
        e.parent === traveler.state.route &&
        e.props.x === traveler.state.x &&
        e.props.y === traveler.state.y,
    );
  const chapter = story && p.entities.find((e) => e.id === story.state.current);
  const focused = (object ?? chapter ?? tile)?.id;
  useEffect(() => {
    onFocusEntity?.(focused);
  }, [onFocusEntity, focused]);
  const layout = story
    ? "dialogue"
    : map && (oneRoute || inline)
      ? "bottom"
      : "side";
  const statsPanel = (
    <div className="gs-score" aria-label="当前状态">
      {!!Object.keys(p.globals).length && stats(p.globals, p.labels)}
      {activePlayers.map((e) =>
        textOnly || !standard ? (
          overview(e, p)
        ) : (
          <section key={e.id} aria-label={e.name}>
            {activePlayers.length > 1 && <h3>{e.name}</h3>}
            {stats(e.attrs, p.labels)}
          </section>
        ),
      )}
    </div>
  );
  const actions = (
    <div className="gs-decisions">
      {p.result ? (
        <div className="gs-result" role="status">
          {p.result.outcome === "success" ? <CheckCircle2 /> : <Flag />}
          <h2>
            {p.result.outcome === "success"
              ? "挑战成功"
              : p.result.outcome === "failure"
                ? "本局结束"
                : p.result.outcome === "draw"
                  ? "平局"
                  : "已完成"}
          </h2>
          <p>{p.result.message}</p>
        </div>
      ) : (
        <Controls selected={picked} key={sceneKey} host={host} state={state} />
      )}
      <div aria-live="polite" className="gs-reports">
        {latest.map((line, i) => (
          <p className="gs-report" key={i}>
            {line}
          </p>
        ))}
      </div>
    </div>
  );
  return (
    <div
      className="gs-renderer gs-player"
      data-layout={layout}
      data-inline={inline || undefined}
    >
      {story ? (
        <div className="gs-play-stage">
          <ViewBoundary
            fallback={
              <>
                <TextRegion projection={p} region={story} />
                {actions}
              </>
            }
          >
            <Passage
              flow={story}
              entities={p.entities}
              assets={assets}
              status={statsPanel}
            >
              {actions}
            </Passage>
          </ViewBoundary>
        </div>
      ) : (
        <>
          {layout === "bottom" && statsPanel}
          <div className="gs-play-stage">
            {textOnly || !regions.length
              ? root && <TextRegion region={root} projection={p} />
              : regions.map(({ entity: e, view }) => {
                  const Custom = registry.widget("player", view);
                  return (
                    <ViewBoundary
                      key={JSON.stringify([
                        e.id,
                        p.generation,
                        p.sceneId,
                        view,
                      ])}
                      fallback={<TextRegion region={e} projection={p} />}
                    >
                      {Custom ? (
                        <Custom
                          host={host}
                          snapshot={state}
                          entity={e}
                          select={inspect}
                        />
                      ) : view === "map" ? (
                        <GridMap
                          map={e}
                          entities={p.entities}
                          assets={assets}
                          selected={picked}
                          select={inspect}
                        />
                      ) : view === "story" ? (
                        <Passage
                          flow={e}
                          entities={p.entities}
                          assets={assets}
                        />
                      ) : (
                        <TextRegion region={e} projection={p} />
                      )}
                    </ViewBoundary>
                  );
                })}
            {object && (
              <div className="gs-selection">
                <MapPin size={15} />
                <strong>{object.name}</strong>
                {Object.entries(object.attrs).map(([id, v]) => (
                  <span key={id}>
                    {p.labels[id] ?? id} {String(v)}
                  </span>
                ))}
                {typeof object.props.radius === "number" && (
                  <span>参考半径 {object.props.radius} 格</span>
                )}
                {object.props.description && (
                  <span>{String(object.props.description)}</span>
                )}
              </div>
            )}
          </div>

          <aside className="gs-play-controls">
            {layout === "side" && (
              <>
                <div className="gs-pane-title">
                  <span>当前状态</span>
                  <span>{p.name}</span>
                </div>
                {statsPanel}
              </>
            )}
            {actions}
            {!!instructions && (
              <p className="gs-instructions">{String(instructions)}</p>
            )}
          </aside>
        </>
      )}
    </div>
  );
}
