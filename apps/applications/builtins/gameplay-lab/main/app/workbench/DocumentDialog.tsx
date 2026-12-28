import { useState, useRef } from "react";
import { Copy, FileInput } from "lucide-react";
import type { Editor } from "../../editor";
import { writeClipboardText } from "../host";
import { message } from "../host/files";
import { Dialog } from "../projects/Dialog";
import type { EditSession, SessionView } from "./edit-session";

type Props = {
  session: EditSession;
  view: SessionView;
  editor: Editor;
  close: () => void;
};
export function DocumentDialog({ session, view, editor, close }: Props) {
  const [draft, set] = useState(() =>
    JSON.stringify(view.current.game, null, 2),
  );
  const [error, notify] = useState(""),
    [busy, wait] = useState(false),
    [note, report] = useState("");
  const input = useRef<HTMLTextAreaElement>(null),
    file = useRef<HTMLInputElement>(null);
  const [base] = useState(view.stamp);
  async function copy() {
    try {
      await writeClipboardText(draft);
      report("已复制。");
    } catch {
      input.current?.focus();
      input.current?.select();
      report("已选中全部内容，可按 ⌘C 或 Ctrl+C 复制。");
    }
  }
  async function read(file: File) {
    wait(true);
    notify("");
    report("");
    try {
      set(await file.text());
    } catch (e) {
      notify(message(e));
    } finally {
      wait(false);
    }
  }
  function preview() {
    try {
      const doc = editor.parse(JSON.parse(draft));
      if (!doc.ok || doc.readOnly)
        throw Error(
          doc.diagnostics.map((d) => d.message).join(" · ") ||
            "这份文档只能查看。",
        );
      const next = session.preview(base, {
        type: "replaceGame",
        game: doc.game,
      });
      if (next.status === "review") close();
      if (next.status === "stale") notify("文档已经变化，请重新打开。");
      if (next.status === "unchanged") report("内容没有变化。");
      if (next.status === "needsResolution" || next.status === "rejected")
        notify(next.diagnostics.map((d) => d.message).join(" · "));
    } catch (e) {
      notify(message(e));
    }
  }
  return (
    <Dialog title="游戏文档 JSON" close={close} busy={busy}>
      <p>
        这里只包含游戏数据和资源标识。导入会整体替换游戏，保留当前项目资源。要复制完整项目，请用另存为。
      </p>
      <input
        type="file"
        ref={file}
        hidden
        accept=".json,application/json"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void read(f);
          e.target.value = "";
        }}
      />
      <div className="gs-list-actions">
        <button disabled={busy} onClick={() => void copy()}>
          <Copy />
          复制文档
        </button>
        <button
          disabled={view.readOnly || busy}
          onClick={() => file.current?.click()}
        >
          <FileInput />
          读取 JSON 文件
        </button>
      </div>
      <textarea
        ref={input}
        className="gs-code"
        spellCheck={false}
        value={draft}
        aria-label="游戏 JSON"
        readOnly={view.readOnly || busy}
        onChange={(e) => {
          set(e.target.value);
          notify("");
          report("");
        }}
      />
      {error && <p role="alert">{error}</p>}
      {note && <p role="status">{note}</p>}
      <footer>
        <button disabled={busy} onClick={close}>
          关闭
        </button>
        <button
          className="gs-primary"
          disabled={busy || view.readOnly}
          onClick={preview}
        >
          预览修改
        </button>
      </footer>
    </Dialog>
  );
}
