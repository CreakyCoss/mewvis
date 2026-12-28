import { useState, useRef, useEffect } from "react";
import { ImagePlus, ImageOff, Trash2 } from "lucide-react";
import type { Editor } from "../../editor";
import type { EditSession, SessionView, SubmitResult } from "./edit-session";
import { Dialog } from "../projects/Dialog";
import { message } from "../host/files";

function Thumbnail({ blob }: { blob?: Blob }) {
  const [src, set] = useState<string>();
  useEffect(() => {
    if (!blob?.type.startsWith("image/")) {
      set(undefined);
      return;
    }
    const url = URL.createObjectURL(blob);
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return src ? <img className="gs-thumb" src={src} alt="" /> : <ImageOff />;
}
function bytes(n: number) {
  return n > 1024 * 1024
    ? (n / 1024 / 1024).toFixed(1) + " MiB"
    : Math.max(1, Math.round(n / 1024)) + " KiB";
}
type Props = {
  session: EditSession;
  view: SessionView;
  editor: Editor;
  close: () => void;
};
export function ResourcesDialog({ session, view, editor, close }: Props) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false),
    [addition, name] = useState("");
  const [selected, select] = useState<string>();
  const file = useRef<HTMLInputElement>(null);
  const { assets, game } = view.current;
  const missing = [
    ...new Set(editor.validate(game).assetUses.map((a) => a.id)),
  ].filter((id) => !assets.some((a) => a.id === id));
  function check(r: SubmitResult) {
    if (r.status === "stale") setError("名称已存在或项目已更新，请重新选择。");
    else if (r.status === "needsResolution" || r.status === "rejected")
      setError(r.diagnostics[0].message);
    else {
      setError("");
      name("");
    }
  }
  async function read(image: File) {
    setBusy(true);
    try {
      if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(image.type))
        throw Error("请选择 PNG、JPEG、WebP、GIF 或 AVIF 图片。");
      const blob = new Blob([await image.arrayBuffer()], { type: image.type });
      // Decode the selected file before it enters project history.
      const decoded = await createImageBitmap(blob);
      decoded.close();
      if (selected && assets.some((a) => a.id === selected))
        check(session.replaceAsset(view.stamp, selected, blob));
      else {
        const base = image.name.replace(/\.[^.]+$/, "").trim() || "image";
        let id = base,
          i = 1;
        while (assets.some((a) => a.id === id)) id = base + "-" + ++i;
        check(
          session.addAsset(
            view.stamp,
            selected ?? (addition.trim() || id),
            blob,
          ),
        );
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  function pick(id?: string) {
    select(id);
    setError("");
    file.current?.click();
  }
  return (
    <Dialog title="项目资源" busy={busy} close={close}>
      <p>
        替换图片后，使用它的组件会同步变化。可以撤销，已开始的试玩保留原图。
      </p>
      <input
        hidden
        type="file"
        aria-label="选择图片"
        ref={file}
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        onChange={(e) => {
          const image = e.target.files?.[0];
          e.target.value = "";
          if (image) void read(image);
        }}
      />
      {!view.readOnly && (
        <div className="gs-inline">
          <input
            aria-label="新资源标识"
            placeholder="新资源标识，默认使用文件名"
            value={addition}
            onChange={(e) => name(e.target.value)}
          />
          <button className="gs-primary" disabled={busy} onClick={() => pick()}>
            <ImagePlus />
            添加图片
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {missing.map((id) => (
        <div key={id} className="gs-between">
          <span>缺少资源 · {id}</span>
          <button disabled={busy || view.readOnly} onClick={() => pick(id)}>
            补充图片
          </button>
        </div>
      ))}
      {!assets.length && !missing.length && (
        <div className="gs-empty">项目尚无图片</div>
      )}
      {assets.map((a) => {
        const uses = editor.references(game, { kind: "asset", id: a.id }).uses;
        return (
          <section key={a.id} className="gs-file-row">
            <Thumbnail blob={a.blob} />
            <div>
              <strong>{a.id}</strong>
              <small>
                {a.blob ? bytes(a.blob.size) : "文件缺失"} · {uses.length}{" "}
                处引用
              </small>
            </div>
            <button
              disabled={busy || view.readOnly}
              aria-label={"替换资源 " + a.id}
              onClick={() => pick(a.id)}
            >
              替换
            </button>
            <button
              disabled={busy || view.readOnly || !!uses.length}
              title={uses.length ? "请先解除引用" : "从项目移除"}
              aria-label={"移除资源 " + a.id}
              className="gs-icon gs-danger"
              onClick={() => check(session.removeAsset(view.stamp, a.id))}
            >
              <Trash2 />
            </button>
          </section>
        );
      })}
      <footer>
        <button disabled={busy} onClick={close}>
          完成
        </button>
      </footer>
    </Dialog>
  );
}
