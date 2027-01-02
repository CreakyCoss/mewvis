import type { Editor } from "../../editor";
import type { EditHost, EditSnapshot } from "../../renderer/contracts";
import { assetReader } from "../projects/assets";
import type { EditSession, SessionView } from "./edit-session";
import { openingProbe } from "../play/opening-probe";

export function createEditHost(
  editor: Editor,
  session: EditSession,
  beforeFocus: () => boolean = () => true,
): EditHost {
  let prior: SessionView | undefined, snapshot: EditSnapshot;
  const probes = new WeakMap<
    EditSnapshot["game"],
    ReturnType<typeof openingProbe>
  >();
  function read() {
    const state = session.read();
    if (prior !== state) {
      const { game, assets } = state.current;
      const inspections = new Map<string, ReturnType<Editor["inspect"]>>();
      snapshot = {
        stamp: state.stamp,
        game,
        sceneId: state.sceneId,
        target: state.target,
        diagnostics: state.diagnostics,
        readOnly: state.readOnly,
        opening() {
          if (!state.canPlay || state.sceneId !== game.entrySceneId) return;
          if (!probes.has(game)) probes.set(game, openingProbe(editor, game));
          return probes.get(game);
        },
        assetIds: assets.map((a) => a.id),
        assets:
          prior?.current.assets === assets
            ? snapshot.assets
            : assetReader(assets),
        describe: editor.describe,
        inspect(t) {
          const key = JSON.stringify([t.kind, t.sceneId, t.prototypeId, t.id]);
          const cached = inspections.get(key);
          if (cached) return cached;
          const result = editor.inspect(game, t);
          inspections.set(key, result);
          return result;
        },
        references: (t) => editor.references(game, t),
        planIds: (requests) => editor.planIds(game, requests),
      };
      prior = state;
    }
    return snapshot;
  }
  return {
    read,
    subscribe: session.subscribe,
    submit: session.submit,
    preview: session.preview,
    accept: session.accept,
    cancel: session.cancel,
    endGroup: session.endGroup,
    focus(target) {
      if (beforeFocus()) session.focus(target);
    },
    reveal(mode, target) {
      if (beforeFocus()) session.focus(target, mode);
    },
  };
}
