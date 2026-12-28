import { PencilLine, Play, SquareDashed } from "lucide-react";
import type { TemplateManifest } from "../../templates/contracts";
function Cover({ item }: { item: TemplateManifest }) {
  const art = item.coverSprites;
  const source = item.assets.find((a) => a.id === art?.asset)?.source;
  if (!art || !source || !art.frames.length) return null;
  const { columns, rows, frames } = art;
  return (
    <div
      aria-hidden
      className={"gs-cover-sprites" + (frames.length === 1 ? " single" : "")}
    >
      {frames.length > 1 && (
        <svg viewBox="0 0 600 170" preserveAspectRatio="none">
          <path
            fill="none"
            d="M -10 107 Q 75 34 140 86 T 305 76 T 472 69 Q 516 95 562 162"
            stroke="#fff4cb"
            strokeWidth={4}
            strokeDasharray="8 9"
          />
        </svg>
      )}
      {frames.map((frame, i) => (
        <i
          key={i}
          style={{
            backgroundImage: "url(" + source + ")",
            backgroundSize: columns * 100 + "% " + rows * 100 + "%",
            backgroundPosition:
              ((frame % columns) * 100) / Math.max(1, columns - 1) +
              "% " +
              (Math.floor(frame / columns) * 100) / Math.max(1, rows - 1) +
              "%",
          }}
        />
      ))}
    </div>
  );
}
export function TemplateGallery({
  items,
  busy,
  open,
}: {
  items: TemplateManifest[];
  busy: boolean;
  open: (id: string | undefined, play: boolean) => void;
}) {
  return (
    <section className="gs-showcase">
      <div className="gs-between">
        <div>
          <h1>从模板开始</h1>
          <p>先试玩，随时改规则。保存后成为你的独立项目。</p>
        </div>
        <button onClick={() => open(undefined, false)} disabled={busy}>
          <SquareDashed />
          从空白开始
        </button>
      </div>
      <div className="gs-gallery" data-trio={items.length === 3}>
        {items.map((t) => (
          <article
            key={t.id}
            aria-label={t.title}
            style={{
              backgroundImage: t.cover ? "url(" + t.cover + ")" : undefined,
            }}
          >
            <Cover item={t} />
            <div className="gs-cover-content">
              <span>{t.tags.join(" · ")}</span>
              <h2>{t.title}</h2>
              <p>{t.summary}</p>
              <div className="gs-cover-actions">
                <button
                  aria-label={"试玩" + t.title}
                  disabled={busy}
                  onClick={() => open(t.id, true)}
                >
                  <Play fill="currentColor" />
                  立即试玩
                </button>
                <button
                  aria-label={"编辑" + t.title + "副本"}
                  disabled={busy}
                  onClick={() => open(t.id, false)}
                >
                  <PencilLine />
                  编辑副本
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
