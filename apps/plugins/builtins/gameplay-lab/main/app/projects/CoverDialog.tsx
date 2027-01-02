import { useState, type PointerEvent } from "react";
import { Check, Image, Images, RotateCcw, Scan, ZoomIn } from "lucide-react";
import { Dialog } from "../ui/Dialog";
import { ProjectPoster } from "./Poster";
import { defaultCover } from "./artwork";
import { sameCover, type Content, type ProjectCover } from "./project";
import { message } from "../host/files";

export function CoverDialog({
  content,
  close,
  apply,
}: {
  content: Content;
  close: () => void;
  apply: (value: ProjectCover) => void | Promise<void>;
}) {
  const available = content.assets.filter(
    (a) => a.blob && a.type.startsWith("image/"),
  );
  const [framing, change] = useState(content.cover ?? defaultCover);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, ask] = useState(false);
  const { x, y, zoom, source } = framing;
  const dirty = !sameCover(framing, content.cover ?? defaultCover);
  const leave = () => (dirty ? ask(true) : close());
  function focus(x: number, y: number) {
    const clip = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
    change({ ...framing, x: clip(x), y: clip(y) });
  }
  function place(e: PointerEvent<HTMLButtonElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    focus(
      ((e.clientX - r.left) * 100) / r.width,
      ((e.clientY - r.top) * 100) / r.height,
    );
  }
  async function save() {
    setBusy(true);
    setError("");
    try {
      await apply(framing);
      close();
    } catch (e) {
      setError(message(e));
      ask(false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title="调整封面" close={leave} busy={busy}>
      <fieldset className="gs-cover-editor" disabled={busy}>
        <div className="gs-cover-pick" role="group" aria-label="选择封面来源">
          <button
            aria-pressed={source === "art"}
            onClick={() => change(defaultCover)}
          >
            <Image />
            默认封面
          </button>
          <button
            aria-pressed={source === "scene"}
            onClick={() => change({ ...defaultCover, source: "scene" })}
          >
            <Scan />
            场景取景
          </button>
          <button
            disabled={!available.length}
            aria-pressed={source === "asset"}
            onClick={() =>
              change({
                ...defaultCover,
                source: "asset",
                assetId: available[0].id,
              })
            }
          >
            <Images />
            项目素材
          </button>
        </div>
        {source === "asset" && (
          <select
            aria-label="封面图片"
            value={framing.assetId}
            onChange={(e) =>
              change({
                ...defaultCover,
                source: "asset",
                assetId: e.target.value,
              })
            }
          >
            {available.map((a) => (
              <option key={a.id} value={a.id}>
                {a.id}
              </option>
            ))}
          </select>
        )}
        <button
          className="gs-viewfinder"
          aria-label="封面焦点"
          aria-describedby="gs-cover-hint"
          onPointerDown={(e) => {
            if (e.button === 0) {
              e.currentTarget.setPointerCapture(e.pointerId);
              place(e);
            }
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) place(e);
          }}
          onKeyDown={(e) => {
            const arrows: Record<string, [number, number]> = {
              ArrowLeft: [-1, 0],
              ArrowRight: [1, 0],
              ArrowUp: [0, -1],
              ArrowDown: [0, 1],
            };
            const delta = arrows[e.key];
            if (!delta) return;
            e.preventDefault();
            focus(x + delta[0] * 2, y + delta[1] * 2);
          }}
        >
          <ProjectPoster content={content} framing={framing} />
          <span
            className="gs-reticle"
            style={{ left: x + "%", top: y + "%" }}
          />
        </button>
        <small id="gs-cover-hint">
          点按或拖动选择焦点，也可以使用方向键微调。
        </small>
        <div className="gs-between gs-cover-zoom">
          <ZoomIn />
          <input
            aria-label="封面缩放"
            type="range"
            min={100}
            max={210}
            value={zoom}
            onChange={(e) =>
              change({ ...framing, zoom: e.target.valueAsNumber })
            }
          />
          <output>{zoom}%</output>
          <button
            onClick={() => change({ ...framing, x: 50, y: 50, zoom: 100 })}
          >
            <RotateCcw />
            重置取景
          </button>
        </div>
        <div className="gs-cover-previews">
          <div className="gs-mini-banner">
            <ProjectPoster content={content} framing={framing} />
            <strong>{content.name}</strong>
          </div>
          <div className="gs-mini-tile">
            <ProjectPoster content={content} framing={framing} />
            <strong>{content.name}</strong>
          </div>
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {confirm && <p>封面尚未应用，要保留这次取景吗？</p>}
      <footer>
        {confirm && (
          <button className="gs-danger" onClick={close} disabled={busy}>
            放弃调整
          </button>
        )}
        <button disabled={busy} onClick={confirm ? () => ask(false) : leave}>
          {confirm ? "继续调整" : "取消"}
        </button>
        <button
          disabled={busy}
          className="gs-primary"
          onClick={() => void save()}
        >
          <Check />
          应用封面
        </button>
      </footer>
    </Dialog>
  );
}
