import {
  useSyncExternalStore,
  useState,
  useEffect,
  useRef,
  useContext,
  useMemo,
  useCallback,
} from "react";
import { Box, Plus, X, Settings2, ArrowRight } from "lucide-react";
import {
  byId,
  nodes,
  type Attribute,
  type Parameter,
  type Global,
} from "../../../editor/protocol";
import type { EditorSurface } from "../shared/EditorSurface";
import type { ViewRegistry } from "../../registry";
import { Input, InputScope, feedback, useFinishAll } from "../shared/Input";
import { EditingViews } from "../shared/Widget";
import { ViewBoundary } from "../shared/Boundary";
import { RoutePanel } from "../grid/RoutePanel";
import { SceneCanvas } from "../shared/SceneCanvas";
import { Explorer } from "./Explorer";
import { AddChildren, NodeInspector } from "./NodeInspector";
import { Shortcut, FieldInspector, ValueControl } from "./Values";
import { DefinitionSheet, type DefKind } from "./DefinitionSheet";
import { RuleEditor } from "./RuleEditor";
import { ruleLinks } from "./rule-flow";
import { RuleList, RuleFlow } from "./RuleFlow";
import { RuleInspector } from "./RuleInspector";
import { References } from "./References";
import { RuleLibrary } from "./RuleLibrary";
import {
  nodeTarget,
  ruleList,
  type InspectorProps,
  type Perform,
} from "./tools";

type Dialog = "library" | "rule" | "new-rule" | DefKind;
function Definition({
  ctx,
  current,
  open,
}: {
  ctx: InspectorProps;
  current: Attribute | Parameter | Global;
  open: () => void;
}) {
  const { host, snap, perform } = ctx;
  const { sceneId, id, kind } = snap.target,
    scope = sceneId ? "scene" : "game";
  return (
    <>
      <p>
        {sceneId ? "当前场景" : "整个游戏"} · {current.label}
      </p>
      {"value" in current && (
        <>
          <Input
            host={host}
            name={current.label}
            group={id}
            value={current.value}
            disabled={snap.readOnly}
            def={current}
            submit={(v) =>
              host.submit(
                host.read().stamp,
                { type: "setParameter", scope, sceneId, id, value: v },
                id,
              )
            }
          />
          <div className="gs-between">
            <span>简单编辑入口</span>
            <Shortcut
              ctx={ctx}
              label={current.label}
              binding={{ kind: "param", scope, id }}
            />
          </div>
        </>
      )}
      {"initial" in current && (
        <ValueControl
          ctx={ctx}
          global
          group={id}
          value={current.initial}
          def={current}
          name="初始值"
          shortcut={{ kind: "globalInitial", id }}
          set={(v) => ({
            type: "setGlobalInitial",
            id,
            value: v as Global["initial"],
          })}
        />
      )}
      <div className="gs-button-row">
        <button onClick={open} disabled={snap.readOnly}>
          <Settings2 />
          编辑定义
        </button>
        <button
          className="gs-danger"
          disabled={snap.readOnly}
          onClick={() =>
            perform(
              kind === "global"
                ? { type: "removeGlobal", id }
                : {
                    type:
                      kind === "param" ? "removeParameter" : "removeAttribute",
                    scope,
                    sceneId,
                    id,
                  },
              undefined,
              true,
            )
          }
        >
          删除定义
        </button>
      </div>
    </>
  );
}
function Inspector({
  ctx,
  links,
  show,
}: {
  ctx: InspectorProps;
  links: ReturnType<typeof ruleLinks>;
  show: (d: Dialog, editing?: boolean) => void;
}) {
  const { snap, host, scene, perform } = ctx;
  const { game, target: t } = snap,
    sceneId = scene.id,
    group = t.sceneId ? scene : game;
  const disabled = snap.readOnly;
  const definition =
    t.kind === "param"
      ? byId(group.parameters, t.id)
      : t.kind === "global"
        ? byId(game.globals, t.id)
        : t.kind === "attribute"
          ? byId(group.attributes, t.id)
          : undefined;
  const field =
    t.kind === "field" ? byId(group.authoring?.fields ?? [], t.id) : undefined;
  const node =
    t.kind === "node"
      ? byId(nodes(scene.root), t.id)
      : t.kind === "prototype"
        ? byId(game.prototypes, t.id)
        : undefined;
  const rule = t.kind === "rule" ? byId(ruleList(snap, t), t.id) : undefined;
  const info = snap.inspect(t);
  const registry = useContext(EditingViews);
  const id =
    info.definition &&
    registry?.resolve({
      slot: "panel",
      type: info.definition.type,
      capabilities: info.definition.provides,
    });
  const Panel = registry?.widget("panel", id);
  const title =
    definition?.label ??
    info.definition?.label ??
    {
      scene: "场景设置",
      game: "游戏设置",
      node: "组件",
      param: "参数",
      global: "全局变量",
      attribute: "属性",
      rule: "规则",
      asset: "资源",
      prototype: "实例原型",
      field: "简单字段",
    }[t.kind];
  const panel = useRef<HTMLElement>(null);
  const [rules, setRules] = useState(!!rule);
  const finish = useFinishAll();
  const properties = () => {
    if (!finish()) return;
    if (!rule) {
      setRules(false);
      return;
    }
    if (t.prototypeId) host.focus({ kind: "prototype", id: t.prototypeId });
    else if (rule.ownerId && t.sceneId)
      host.focus(nodeTarget(t.sceneId, rule.ownerId));
    else if (t.sceneId) host.focus({ kind: "scene", id: t.sceneId });
    else host.focus({ kind: "game", id: "game" });
  };
  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0;
  }, [t]);
  return (
    <aside className="gs-inspector gs-properties" ref={panel}>
      <div className="gs-categories" role="group" aria-label="高级编辑面板">
        <button onClick={properties} aria-pressed={!rules}>
          属性
        </button>
        <button
          onClick={() => {
            if (finish()) setRules(true);
          }}
          aria-pressed={rules}
        >
          规则
        </button>
      </div>
      <div className="gs-between">
        <h2>
          <Box />
          {title}
        </h2>
        <small>{t.id}</small>
      </div>
      {info.diagnostics.map((d, i) => (
        <p key={i} role="alert">
          {d.message}
        </p>
      ))}
      {rules ? (
        rule ? (
          <>
            <RuleInspector ctx={ctx} r={rule} open={() => show("rule")} />
            <References ctx={ctx} />
          </>
        ) : (
          <RuleList
            ctx={ctx}
            links={links}
            library={() => show("library")}
            add={() => show("new-rule")}
          />
        )
      ) : (
        <>
          {Panel ? (
            <ViewBoundary
              fallback={<small>扩展面板加载失败，可使用下方通用编辑。</small>}
            >
              <Panel host={host} snapshot={snap} />
            </ViewBoundary>
          ) : id === "ambiguous" ? (
            <small>多个面板适用，已使用通用编辑。</small>
          ) : id === "route-properties" && node ? (
            <RoutePanel host={host} snapshot={snap} node={node} />
          ) : null}
          {node && (
            <NodeInspector
              ctx={ctx}
              node={node}
              addDef={() => show("attribute")}
            />
          )}
          {field && <FieldInspector ctx={ctx} field={field} />}
          {definition && (
            <Definition
              ctx={ctx}
              current={definition}
              open={() => show(t.kind as DefKind, true)}
            />
          )}
          {t.kind === "game" && (
            <>
              <Input
                name="游戏标题"
                host={host}
                group="title"
                value={game.title}
                disabled={disabled}
                submit={(v) =>
                  host.submit(host.read().stamp, {
                    type: "setTitle",
                    title: String(v),
                  })
                }
              />
              <label className="gs-field">
                入口场景
                <select
                  value={game.entrySceneId}
                  disabled={disabled}
                  onChange={(e) =>
                    perform({ type: "setEntryScene", sceneId: e.target.value })
                  }
                >
                  {game.scenes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="gs-field">
                启用逻辑时钟
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={!!game.clock}
                  onChange={(e) =>
                    perform({
                      type: "setClock",
                      ticksPerSecond: e.target.checked ? 10 : undefined,
                    })
                  }
                />
              </label>
              {game.clock && (
                <Input
                  name="每秒逻辑刻"
                  host={host}
                  group="clock"
                  value={game.clock.ticksPerSecond}
                  disabled={disabled}
                  submit={(v) =>
                    host.submit(host.read().stamp, {
                      type: "setClock",
                      ticksPerSecond: Number(v),
                    })
                  }
                />
              )}
              <div className="gs-button-row">
                <button disabled={disabled} onClick={() => show("global")}>
                  <Plus />
                  全局变量
                </button>
                <button disabled={disabled} onClick={() => show("prototype")}>
                  <Plus />
                  实例原型
                </button>
              </div>
            </>
          )}
          {t.kind === "scene" && (
            <>
              <Input
                name="场景名称"
                host={host}
                group="scene-name"
                value={scene.name}
                disabled={disabled}
                submit={(v) =>
                  host.submit(host.read().stamp, {
                    type: "renameScene",
                    sceneId,
                    name: String(v),
                  })
                }
              />
              <AddChildren ctx={ctx} parent={scene.root} />
              <button
                onClick={() => host.focus(nodeTarget(sceneId, scene.root.id))}
              >
                查看根组件
                <ArrowRight />
              </button>
            </>
          )}
          {(t.kind === "scene" || t.kind === "game") && (
            <div className="gs-button-row">
              <button onClick={() => show("param")} disabled={disabled}>
                <Plus />
                共享参数
              </button>
              <button onClick={() => show("attribute")} disabled={disabled}>
                <Plus />
                对象属性
              </button>
            </div>
          )}
          <References ctx={ctx} />
        </>
      )}
    </aside>
  );
}

function Workspace({
  host,
  stage,
  trial,
  dialog,
  set,
  registry,
}: Omit<EditorSurface, "activate"> & {
  registry: ViewRegistry;
  dialog?: Dialog;
  set: (v?: Dialog) => void;
}) {
  const snap = useSyncExternalStore(host.subscribe, host.read, host.read);
  const { game, target: t } = snap;
  const scene = byId(game.scenes, snap.sceneId)!;
  const [notice, setNotice] = useState("");
  const links = useMemo(() => ruleLinks(snap), [snap]);
  const [expanded, expand] = useState(false);
  const diagram = expanded && links.length > 0;
  const [pane, select] = useState("properties");
  const finish = useFinishAll();
  const [editing, edit] = useState(false);
  const show = (next: Dialog, isEdit = false) => {
    if (finish()) {
      setNotice("");
      edit(isEdit);
      set(next);
    }
  };
  const close = () => set(undefined);
  const perform: Perform = (cmd, focus, preview) => {
    if (!finish()) return false;
    const result = preview
      ? host.preview(snap.stamp, cmd)
      : host.submit(snap.stamp, cmd);
    setNotice(feedback(result));
    if (result.status === "accepted" && focus) {
      host.focus(focus);
      select("properties");
    }
    return result.status === "accepted";
  };
  const ctx = { host, snap, scene, perform };
  const group = t.sceneId ? scene : game;
  const current =
    t.kind === "param"
      ? byId(group.parameters, t.id)
      : t.kind === "global"
        ? byId(game.globals, t.id)
        : t.kind === "attribute"
          ? byId(group.attributes, t.id)
          : undefined;
  const previous =
    t.kind === "rule" ? byId(ruleList(snap, t), t.id) : undefined;
  useEffect(() => {
    select("properties");
    setNotice("");
  }, [JSON.stringify(t)]);
  const playing = !!stage;
  useEffect(() => {
    if (playing) select("canvas");
  }, [playing]);
  return (
    <div className="gs-renderer gs-advanced" data-pane={pane} key={scene.id}>
      <div className="gs-pane-tabs">
        {[
          ["tree", "游戏结构"],
          ["canvas", stage ? "实时试玩" : "画布"],
          ["properties", "属性和规则"],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => {
              if (finish()) select(id);
            }}
            aria-pressed={pane === id}
          >
            {label}
          </button>
        ))}
      </div>
      <Explorer {...ctx} select={() => select("properties")} add={show} />
      <div className="gs-design">
        {stage ?? (
          <>
            {!diagram && (
              <SceneCanvas
                host={host}
                snapshot={snap}
                registry={registry}
                advanced
                notify={setNotice}
              />
            )}
            <RuleFlow
              key={JSON.stringify(t)}
              ctx={ctx}
              links={links}
              expanded={diagram}
              expand={expand}
              edit={() => show("rule")}
              trial={trial}
            />
          </>
        )}
      </div>
      <Inspector key={JSON.stringify(t)} ctx={ctx} links={links} show={show} />
      {notice && (
        <div role="alert" className="gs-inspector-error">
          {notice}
          <button aria-label="关闭提示" onClick={() => setNotice("")}>
            <X />
          </button>
        </div>
      )}
      {dialog === "library" ? (
        <RuleLibrary {...ctx} close={close} custom={() => show("new-rule")} />
      ) : dialog === "rule" || dialog === "new-rule" ? (
        <RuleEditor
          {...ctx}
          close={close}
          current={dialog === "rule" ? previous : undefined}
        />
      ) : dialog ? (
        <DefinitionSheet
          {...ctx}
          close={close}
          kind={dialog}
          current={editing && dialog === t.kind ? current : undefined}
        />
      ) : null}
    </div>
  );
}
export function AdvancedEditor({
  activate,
  ...props
}: EditorSurface & { registry: ViewRegistry }) {
  const [dialog, set] = useState<Dialog>();
  const activateTools = useCallback<EditorSurface["activate"]>(
    (api) => activate({ ...api, openRuleLibrary: () => set("library") }),
    [activate],
  );
  return (
    <InputScope activate={activateTools}>
      <EditingViews.Provider value={props.registry}>
        <Workspace {...props} dialog={dialog} set={set} />
      </EditingViews.Provider>
    </InputScope>
  );
}
