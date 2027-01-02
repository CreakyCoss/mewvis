import { useMemo, useState, useSyncExternalStore } from "react";
import {
  focusedGroup,
  groupFields,
  linkedRules,
  type FieldGroup,
} from "./groups";
import { labelRule } from "../shared/rules";
import {
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Workflow,
} from "lucide-react";
import { byId, isObject, nodes, type Scalar } from "../../../editor/protocol";
import type { EditorSurface } from "../shared/EditorSurface";
import type { EditHost, EditSnapshot } from "../../contracts";
import type { ViewRegistry } from "../../registry";
import { readField, type Field } from "../shared/fields";
import { FieldWidget, EditingViews } from "../shared/Widget";
import { Input, InputScope } from "../shared/Input";
import { ReferenceField } from "../shared/ReferenceField";
import { SceneCanvas } from "../shared/SceneCanvas";
import { OpeningFeedback } from "./OpeningFeedback";

function linkedSource(snap: EditSnapshot, field: Field): Field {
  const value = field.value;
  if (!isObject(value) || value.ref !== "param") return field;
  const scope = value.scope === "game" ? "game" : "scene";
  const scene = byId(snap.game.scenes, snap.sceneId)!;
  const source = readField(snap.game, scene, {
    id: field.id,
    label: field.label,
    target: { kind: "param", scope, id: String(value.id) },
  });
  if (!source.def) return source;
  const count = snap
    .references(source.target)
    .uses.filter((r) => r.kind !== "authoring").length;
  return {
    ...field,
    ...source,
    group: field.group,
    help: [
      field.help,
      "共享参数「" + source.def.label + "」· " + count + " 处使用",
    ]
      .filter(Boolean)
      .join(" · "),
  };
}
function Control({
  field,
  host,
  snap,
}: {
  field: Field;
  host: EditHost;
  snap: EditSnapshot;
}) {
  const { command, target, value } = field;
  const open = () => host.reveal("advanced", target);
  if (!command || value === undefined)
    return <button onClick={open}>{field.label} · 定位失效绑定</button>;
  if (
    isObject(value) &&
    target.kind === "node" &&
    (value.ref === "node" || value.ref === "asset")
  ) {
    const source = byId(
      nodes(byId(snap.game.scenes, snap.sceneId)!.root),
      target.id,
    )!;
    const spec = snap
      .describe()
      .definitions.find((d) => d.kind === "component" && d.type === source.type)
      ?.fields?.[field.key ?? ""];
    return (
      <div className="gs-quick-field">
        <ReferenceField
          snap={snap}
          source={source}
          name={field.label}
          spec={spec}
          value={value}
          submit={(v) => host.submit(host.read().stamp, command(v))}
        />
        <button
          className="gs-icon"
          aria-label={"编辑" + field.label}
          onClick={open}
        >
          <ChevronRight />
        </button>
      </div>
    );
  }
  if (isObject(value) || Array.isArray(value)) {
    const linked = isObject(value) && value.ref === "param" ? value : undefined;
    return (
      <button
        onClick={() =>
          host.reveal(
            "advanced",
            linked
              ? {
                  kind: "param",
                  id: String(linked.id),
                  ...(linked.scope === "scene"
                    ? { sceneId: snap.sceneId }
                    : {}),
                }
              : target,
          )
        }
      >
        {field.label} · {linked ? "编辑共享参数" : "高级设置"}
      </button>
    );
  }
  return (
    <div className="gs-quick-field">
      <Input
        stepper
        host={host}
        group={field.id}
        name={field.label}
        def={field.def}
        disabled={snap.readOnly}
        help={field.help}
        multiline={
          typeof value === "string" &&
          (value.length > 32 || field.key === "body")
        }
        value={value as Scalar}
        submit={(v) => host.submit(host.read().stamp, command(v), field.id)}
      />
      <button
        className="gs-icon"
        aria-label={"查看" + field.label + "的引用"}
        title="在高级编辑中查看引用"
        onClick={open}
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
export function SimpleEditor({
  host,
  activate,
  registry,
  stage,
  trial,
}: EditorSurface & { registry: ViewRegistry }) {
  const snap = useSyncExternalStore(host.subscribe, host.read, host.read);
  const scene = byId(snap.game.scenes, snap.sceneId)!;
  const fields = [
    ...(snap.game.authoring?.fields?.map((f) => ({
      ...readField(snap.game, scene, f, true),
      id: "game:" + f.id,
    })) ?? []),
    ...(scene.authoring?.fields?.map((f) => ({
      ...readField(snap.game, scene, f),
      id: scene.id + ":" + f.id,
    })) ?? []),
  ];
  const [preferred, choose] = useState<string>();
  const groups = groupFields(fields.map((f) => linkedSource(snap, f)));
  const tabs = [...new Set(groups.map((g) => g.tab))];
  const group = focusedGroup(snap, groups, preferred);
  const peers = groups.filter((g) => g.tab === group?.tab);
  const index = peers.indexOf(group);
  const links = useMemo(
    () => (group ? linkedRules(snap, group) : []),
    [snap, group?.id],
  );
  const owners = [
    ...new Set(
      links
        .filter((l) => l.target.sceneId === scene.id)
        .map((l) => l.rule.ownerId)
        .filter(Boolean),
    ),
  ];
  const owner =
    group?.fields.find((f) => f.target.kind === "node")?.target.id ??
    (owners.length === 1 ? owners[0] : undefined);
  const selected =
    snap.target.kind === "node"
      ? byId(nodes(scene.root), snap.target.id)
      : undefined;
  const highlight = selected?.id ?? owner;
  const pick = (g: FieldGroup) => {
    const next = g.fields[0].target;
    host.focus(next);
    if (
      host.read().target === next ||
      (host.read().target === snap.target &&
        g.fields.some((f) => f.target.id === snap.target.id))
    )
      choose(g.id);
  };
  function step(d: number) {
    pick(peers[(index + d + peers.length) % peers.length]);
  }
  return (
    <InputScope activate={activate}>
      <EditingViews.Provider value={registry}>
        <div className="gs-renderer gs-simple" key={scene.id}>
          {stage ?? (
            <SceneCanvas
              host={host}
              snapshot={snap}
              registry={registry}
              highlight={highlight}
            />
          )}
          <aside className="gs-inspector gs-quick">
            {group && (
              <>
                <div
                  className="gs-categories"
                  role="group"
                  aria-label="编辑分类"
                >
                  {tabs.map((t) => (
                    <button
                      key={t}
                      aria-pressed={group.tab === t}
                      onClick={() => pick(groups.find((g) => g.tab === t)!)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <div className="gs-between gs-group-head">
                  <SlidersHorizontal />
                  {peers.length === 1 ? (
                    <h2>{group.name}</h2>
                  ) : (
                    <>
                      <select
                        aria-label="选择编辑对象"
                        value={group.id}
                        onChange={(e) =>
                          pick(peers.find((g) => g.id === e.target.value)!)
                        }
                      >
                        {peers.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                      <button aria-label="上一个对象" onClick={() => step(-1)}>
                        <ChevronLeft />
                      </button>
                      <button aria-label="下一个对象" onClick={() => step(1)}>
                        <ChevronRight />
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
            {selected && (
              <div className="gs-quick-selection gs-between">
                <span>{selected.name}</span>
                <button onClick={() => host.reveal("advanced", snap.target)}>
                  查看属性和规则
                  <ChevronRight />
                </button>
              </div>
            )}
            <div className="gs-settings-fields" key={group?.id}>
              {group?.fields.map((f, i) => {
                const control = (
                  <Control key={f.id + i} field={f} host={host} snap={snap} />
                );
                const cmd = f.command;
                if (f.value === undefined || !cmd) return control;
                const type =
                  f.def?.type ??
                  (isObject(f.value) && f.value.ref === "node"
                    ? "nodeRef"
                    : typeof f.value);
                return (
                  <FieldWidget
                    key={f.id + i}
                    type={type}
                    label={f.label}
                    value={f.value}
                    target={f.target}
                    set={(v) => host.submit(snap.stamp, cmd(v))}
                    snapshot={snap}
                    host={host}
                  >
                    {control}
                  </FieldWidget>
                );
              })}
              {!group && (
                <p>
                  这一关尚未设置常用字段。可在高级编辑中添加参数或修改规则。
                </p>
              )}
            </div>
            {group && (
              <OpeningFeedback
                key={"probe:" + group.id}
                group={group}
                snap={snap}
                host={host}
                first={group === groups[0]}
                links={links}
                trial={trial}
              />
            )}
            {!!links.length && (
              <section className="gs-related">
                <h3>
                  <Workflow />
                  关联规则
                </h3>
                {links.map(({ rule, target }, i) => (
                  <button
                    key={i}
                    className="gs-rule-link"
                    onClick={() => host.reveal("advanced", target)}
                  >
                    {labelRule(snap, rule)}
                    <ChevronRight />
                  </button>
                ))}
              </section>
            )}
            <button
              className="gs-wide"
              onClick={() => host.reveal("advanced", snap.target)}
            >
              打开高级编辑
              <ChevronRight />
            </button>
          </aside>
        </div>
      </EditingViews.Provider>
    </InputScope>
  );
}
