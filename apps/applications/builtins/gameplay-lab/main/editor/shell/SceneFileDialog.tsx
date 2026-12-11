import { useEffect, useRef, useState } from "react";

export function SceneFileDialog({
  mode,
  exportText,
  close,
  importScene,
  copyText,
}: {
  mode: "import" | "export";
  exportText: string;
  close(): void;
  importScene(text: string): string | undefined;
  copyText?(text: string): Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const json = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState("");
  const exporting = mode === "export";

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function read(file?: File) {
    if (!file) return;
    setReading(true);
    setMessage("");
    try {
      setText(await file.text());
    } catch {
      setMessage("无法读取场景文件。");
    } finally {
      setReading(false);
    }
  }

  async function copy() {
    try {
      if (copyText) await copyText(exportText);
      else await navigator.clipboard.writeText(exportText);
      setMessage("已复制场景 JSON。");
    } catch {
      json.current?.focus();
      json.current?.select();
      setMessage("已选中场景 JSON，请手动复制。");
    }
  }

  function download() {
    const url = URL.createObjectURL(
      new Blob([exportText], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "scene.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return (
    <dialog
      ref={dialog}
      className="scene-file-dialog"
      aria-labelledby="scene-file-title"
      onCancel={close}
    >
      <div className="scene-file-content">
        <h2 id="scene-file-title">{exporting ? "导出场景" : "导入场景"}</h2>
        {!exporting && (
          <label className="field">
            场景文件
            <input
              type="file"
              accept=".json,application/json"
              disabled={reading}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                void read(file);
              }}
            />
          </label>
        )}
        <label className="field">
          场景 JSON
          <textarea
            ref={json}
            readOnly={exporting}
            disabled={reading}
            rows={12}
            value={exporting ? exportText : text}
            onChange={(event) => {
              setText(event.target.value);
              setMessage("");
            }}
          />
        </label>
        {message && <p role={exporting ? "status" : "alert"}>{message}</p>}
        <div className="scene-file-actions">
          <button type="button" className="button" onClick={close}>
            {exporting ? "关闭" : "取消"}
          </button>
          {exporting ? (
            <>
              {typeof window !== "undefined" && window.self === window.top && (
                <button type="button" className="button" onClick={download}>
                  下载 JSON
                </button>
              )}
              <button type="button" className="button primary" onClick={copy}>
                复制 JSON
              </button>
            </>
          ) : (
            <button
              type="button"
              className="button primary"
              disabled={reading || !text.trim()}
              onClick={() => {
                const error = importScene(text);
                if (error) setMessage(error);
                else close();
              }}
            >
              导入
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
