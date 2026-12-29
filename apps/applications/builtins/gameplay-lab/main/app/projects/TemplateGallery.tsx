import { ArrowRight, PencilLine, Play } from "lucide-react";
import type { TemplateManifest } from "../../templates/contracts";
import { TemplatePoster } from "./Poster";
import { FilmStrip } from "./FilmStrip";
import { opening, type Selection } from "./openings";

export function TemplateGallery({
  items,
  item,
  choices,
  select,
  busy,
  resumeKeys,
  detail,
  launch,
}: {
  items: TemplateManifest[];
  item: TemplateManifest;
  choices: Record<string, Selection>;
  select: (id: string) => void;
  busy: boolean;
  resumeKeys: string[];
  detail: () => void;
  launch: (play: boolean) => void;
}) {
  const chosen = choices[item.id];
  const options = opening(item, chosen);
  const canContinue = (m: TemplateManifest) =>
    resumeKeys.includes(opening(m, choices[m.id]).key);
  return (
    <section className="gs-showcase" aria-label="探索游戏">
      <article className="gs-banner" key={item.id} aria-label={item.title}>
        <button
          className="gs-banner-art"
          aria-label={"查看" + item.title + "详情"}
          onClick={detail}
          disabled={busy}
        >
          <TemplatePoster item={item} />
        </button>
        <div className="gs-banner-copy">
          <span className="gs-kicker">
            {chosen?.custom || chosen?.index
              ? item.tags[0] + " · " + options.label
              : (item.guide?.tagline ?? item.tags.join(" · "))}
          </span>
          <h1>{item.title}</h1>
          <p>{item.guide?.pitch ?? item.summary}</p>
          <div className="gs-hero-actions">
            <button
              className="gs-primary"
              disabled={busy}
              onClick={() => launch(true)}
            >
              <Play fill="currentColor" />
              {canContinue(item) ? "继续试玩" : "立即试玩"}
            </button>
            <button disabled={busy} onClick={() => launch(false)}>
              <PencilLine />
              用它创作
            </button>
          </div>
          <button className="gs-more" onClick={detail} disabled={busy}>
            查看玩法与版本
            <ArrowRight />
          </button>
        </div>
      </article>
      <FilmStrip
        items={items.map((t) => ({
          id: t.id,
          title: t.title,
          subtitle: canContinue(t) ? "上次试玩" : t.tags.join(" · "),
          poster: <TemplatePoster item={t} />,
        }))}
        current={item.id}
        select={select}
        label="切换游戏"
        disabled={busy}
      />
    </section>
  );
}
