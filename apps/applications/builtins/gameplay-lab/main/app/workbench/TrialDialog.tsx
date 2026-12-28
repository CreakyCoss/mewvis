import { useMemo, useState, type ComponentType } from "react";
import type { Editor } from "../../editor";
import type { TrialProps } from "../../renderer/contracts";
import { createRunSession, type RunSession } from "../play/run-session";
import { replay } from "../play/replay";
import { createTrialHost } from "../play/trial-host";
import { assetReader } from "../projects/assets";
import { message } from "../host/files";
import { Dialog } from "../projects/Dialog";

type Props = {
  start: RunSession;
  baseline?: RunSession;
  editor: Editor;
  close: () => void;
  Panel: ComponentType<TrialProps>;
};
export function TrialDialog({ start, baseline, editor, close, Panel }: Props) {
  const [session, set] = useState(start),
    [note, warn] = useState("");
  const reader = useMemo(() => assetReader(start.source.assets), [start]);
  const host = useMemo(
    () => createTrialHost(editor, session, reader, note),
    [editor, session, reader, note],
  );
  function restart(repeat: boolean) {
    try {
      const result =
        baseline && repeat ? replay(editor, start.source, baseline) : undefined;
      const next =
        result?.session ?? createRunSession(editor, start.source, start.seed);
      session.dispose();
      warn(
        result?.blocked
          ? "第 " + result.blocked.step + " 步停止 · " + result.blocked.reason
          : "",
      );
      set(next);
    } catch (e) {
      warn(message(e));
    }
  }
  return (
    <Dialog
      title="操作试算"
      close={() => {
        session.dispose();
        close();
      }}
    >
      <Panel host={host} restart={restart} canRepeat={!!baseline} />
    </Dialog>
  );
}
