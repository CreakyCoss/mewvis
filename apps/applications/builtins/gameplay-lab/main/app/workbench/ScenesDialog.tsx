import { useState } from "react";
import { byId, type Editor, type EditCommand } from "../../editor";
import type { Creation, SceneAddition } from "../projects/creation";
type TemplateManifest = ReturnType<Creation["templates"]>[number];
type InputValues = NonNullable<SceneAddition["inputs"]>;
type Bindings = NonNullable<SceneAddition["bindings"]>;
import { Dialog } from "../projects/Dialog";
import { TemplateInputs } from "../projects/CreateProjectDialog";
import { message } from "../host/files";
import type { EditSession, SessionView, SubmitResult } from "./edit-session";

type Props = {
  view: SessionView;
  session: EditSession;
  creation: Creation;
  editor: Editor;
  close: () => void;
};
export function ScenesDialog({
  view,
  session,
  creation,
  editor,
  close,
}: Props) {
  const { current, sceneId, stamp, readOnly } = view;
  const { game } = current,
    scene = byId(game.scenes, sceneId)!;
  const [error, notify] = useState(""),
    [busy, wait] = useState(false);
  const [template, choose] = useState<TemplateManifest>();
  const [inputs, set] = useState<InputValues>({}),
    [bindings, bind] = useState<Bindings>({});
  const options = creation.templates("scene");
  function result(r: SubmitResult, id?: string) {
    if (r.status === "rejected" || r.status === "needsResolution") {
      notify(r.diagnostics.map((d) => d.message).join(" · "));
      return;
    }
    if (r.status === "stale") {
      notify("场景已变化，请重新打开。");
      return;
    }
    if (r.status === "accepted" && id)
      session.focus({ kind: "scene", id }, "advanced");
    close();
  }
  function run(cmd: EditCommand, id?: string) {
    result(session.submit(stamp, cmd), id);
  }
  async function insert(m: TemplateManifest) {
    notify("");
    wait(true);
    try {
      result(
        session.prepare(
          stamp,
          await creation.scene(current, { templateId: m.id, inputs, bindings }),
        ),
      );
    } catch (e) {
      notify(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <Dialog
      title={template ? "插入" + template.title : "管理场景"}
      close={close}
      busy={busy}
    >
      {error && <p role="alert">{error}</p>}
      {template ? (
        <>
          <p>{template.summary}</p>
          <fieldset disabled={busy}>
            <TemplateInputs manifest={template} values={inputs} set={set} />
            {template.entries.scene?.bindings?.map((b) => (
              <label key={b.id} className="gs-field">
                {b.label}
                <select
                  value={bindings[b.id]?.id ?? ""}
                  onChange={(e) => {
                    const next = { ...bindings };
                    if (!e.target.value) delete next[b.id];
                    else next[b.id] = { ref: "scene", id: e.target.value };
                    bind(next);
                  }}
                >
                  <option value="">{b.required ? "请选择" : "不绑定"}</option>
                  {game.scenes.map((s) => (
                    <option value={s.id} key={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </fieldset>
          <footer>
            <button
              disabled={busy}
              onClick={() => {
                choose(undefined);
                notify("");
              }}
            >
              返回
            </button>
            <button
              className="gs-primary"
              disabled={busy}
              onClick={() => void insert(template)}
            >
              预览插入
            </button>
          </footer>
        </>
      ) : (
        <>
          <h3>{scene.name}</h3>
          <div className="gs-list-actions">
            <button
              disabled={sceneId === game.entrySceneId || readOnly}
              onClick={() => run({ type: "setEntryScene", sceneId })}
            >
              设为入口
            </button>
            <button
              disabled={readOnly}
              onClick={() => {
                const [id] = editor.planIds(game, [
                  { kind: "scene", base: sceneId },
                ]);
                run({ type: "copyScene", sceneId, newSceneId: id }, id);
              }}
            >
              复制当前场景
            </button>
            <button
              className="gs-danger"
              disabled={
                game.scenes.length < 2 ||
                readOnly ||
                sceneId === game.entrySceneId
              }
              onClick={() =>
                result(session.preview(stamp, { type: "removeScene", sceneId }))
              }
            >
              删除场景
            </button>
          </div>
          {game.entrySceneId === sceneId && (
            <small>当前是游戏入口。删除前请将其他场景设为入口。</small>
          )}
          <h3>添加场景</h3>
          <div className="gs-list-actions">
            <button
              disabled={readOnly}
              onClick={() => {
                const [id] = editor.planIds(game, [
                  { kind: "scene", base: "scene" },
                ]);
                run(
                  {
                    type: "insertScene",
                    sceneId: id,
                    name: "新场景 " + (game.scenes.length + 1),
                  },
                  id,
                );
              }}
            >
              空白场景
            </button>
            {options.map((m) => (
              <button
                key={m.id}
                disabled={readOnly}
                onClick={() => {
                  choose(m);
                  set({});
                  bind({});
                  notify("");
                }}
              >
                {m.title}
              </button>
            ))}
          </div>
        </>
      )}
    </Dialog>
  );
}
