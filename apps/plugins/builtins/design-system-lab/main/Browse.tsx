import type { ReactNode } from "react";
import { ArrowRight, ChevronRight, SearchX } from "lucide-react";
import { searchSamples, findSample, groups, samples } from "design-system/catalog";
import { Empty } from "design-system/components/ui/empty";
import { allLabels, foundations, pages, type Branch } from "./catalog";
import { ComponentGallery } from "./library/Components";
import { patterns, type Pattern } from "./patterns/catalog";
import { GalleryTile, PageTitle } from "./Showcase";
import type { LabNavigation } from "./useLabNavigation";

type Props = { navigation: LabNavigation };
type Foundation = (typeof foundations)[number];
const featured = ["switch", "search-input", "page-header"].map((id) => findSample(id)!);
const foundationKeywords = {
  colors: "主色 界面颜色 色阶 语义色 配色 color palette",
  type: "标题 正文 字号 字重 行高 typography font",
  space: "边距 控件高度 间隔 spacing padding margin size",
  shape: "表面 边框 radius shadow",
  motion: "动画 过渡 速度 animation motion",
};

function Section({
  name,
  navigate,
  children,
}: {
  name: Branch;
  navigate?: LabNavigation["navigate"];
  children: ReactNode;
}) {
  return (
    <section className="lab-block" aria-label={pages[name].label}>
      <div className="lab-section-heading">
        <h2 className="font-semibold">{pages[name].label}</h2>
        {navigate && (
          <button
            type="button"
            className="lab-link app-control-focus"
            aria-label={"查看" + allLabels[name]}
            data-open={"all-" + name}
            onClick={() => navigate(name)}
          >
            查看全部 <ArrowRight aria-hidden />
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

export function FoundationLinks({ navigation, items = foundations }: Props & { items?: readonly Foundation[] }) {
  return (
    <div className="lab-foundation-links">
      {items.map((key) => {
        const { icon: Icon, label } = pages[key];
        return (
          <button
            key={key}
            type="button"
            className="app-control-focus"
            data-open={key}
            onClick={() => navigation.navigate(key)}
          >
            {key === "colors" ? <span className="size-3.5 rounded-full bg-primary" /> : <Icon aria-hidden />}
            {label}
            <ChevronRight className="ml-auto" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}

function PatternThumbnail({ id }: { id: Pattern["id"] }) {
  const rows = (["applications", "management", "appearance", "settings"] as Pattern["id"][]).includes(id);
  return (
    <div className="lab-mini-window" data-scene={id}>
      <div className="lab-mini-row">
        <b />
        <em />
      </div>
      {rows ? (
        [0, 1, 2].map((index) => (
          <div key={index} className="lab-mini-row">
            {id === "applications" && <span />}
            <b />
            {id === "management" || id === "settings" ? <em /> : <i />}
          </div>
        ))
      ) : id === "agents" ? (
        <div className="lab-mini-grid">
          <span />
          <span />
          <span />
        </div>
      ) : (
        <div className="lab-mini-split">
          <div>
            <b />
            <b />
            <b />
          </div>
          <div>
            <b />
            <em />
            <i />
          </div>
        </div>
      )}
    </div>
  );
}

function PatternGallery({ navigation, items }: Props & { items: readonly Pattern[] }) {
  return (
    <div className="library-grid lab-pattern-gallery" data-view="gallery">
      {items.map(({ id, title, scene }) => (
        <GalleryTile key={id} id={id} title={title} scene={scene} open={() => navigation.navigate("patterns", id)}>
          <PatternThumbnail id={id} />
        </GalleryTile>
      ))}
    </div>
  );
}

function Results({ navigation }: Props) {
  const { query, open, search } = navigation;
  const words = query.trim().toLowerCase().split(/\s+/);
  const matches = (text: string) => words.every((word) => text.toLowerCase().includes(word));
  const components = searchSamples(query);
  const examples = patterns.filter(({ id, title, scene }) => matches([id, title, scene].join(" ")));
  const basics = foundations.filter((key) => matches(pages[key].label + " " + foundationKeywords[key]));
  const count = components.length + examples.length + basics.length;
  return (
    <>
      <PageTitle title={pages.search.label}>
        <button type="button" className="lab-link app-control-focus" onClick={() => search("")}>
          清空搜索
        </button>
      </PageTitle>
      <span className="sr-only" role="status">
        {count} 个搜索结果
      </span>
      {components.length > 0 && (
        <Section name="components">
          <ComponentGallery items={components} open={open} query={query} />
        </Section>
      )}
      {examples.length > 0 && (
        <Section name="patterns">
          <PatternGallery items={examples} navigation={navigation} />
        </Section>
      )}
      {basics.length > 0 && (
        <Section name="foundations">
          <FoundationLinks items={basics} navigation={navigation} />
        </Section>
      )}
      {!count && <Empty className="py-20" title="没有匹配项" description="试试其他名称或用途。" icon={<SearchX />} />}
    </>
  );
}

export function Browse({ navigation }: Props) {
  const { page, category, navigate, open } = navigation;
  if (page === "search") return <Results navigation={navigation} />;
  if (page === "components") {
    const group = groups.find((group) => group.title === category);
    return (
      <>
        <PageTitle title={group?.title ?? allLabels.components} />
        <ComponentGallery items={group?.items ?? samples} open={open} sections={group ? "tasks" : "categories"} />
      </>
    );
  }
  if (page === "patterns")
    return (
      <>
        <PageTitle title={allLabels.patterns} />
        <PatternGallery items={patterns} navigation={navigation} />
      </>
    );
  return (
    <>
      <PageTitle title={pages.home.label} />
      <Section name="foundations" navigate={navigate}>
        <FoundationLinks navigation={navigation} />
      </Section>
      <Section name="components" navigate={navigate}>
        <ComponentGallery items={featured} open={open} />
      </Section>
      <Section name="patterns" navigate={navigate}>
        <PatternGallery items={patterns.slice(0, 2)} navigation={navigation} />
      </Section>
    </>
  );
}
