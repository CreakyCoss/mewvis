import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { getApplicationHost } from "@mewvis/plugin-sdk/browser";
import { APP_DISPLAY_NAME } from "@mewvis/product-config";
import { tools, type Catalog, type Entry, type Page } from "./contracts";
import { execute, errorText } from "./client";
import { Sidebar } from "./Sidebar";
import "./styles.css";

type Destination = { id: string; anchor?: string };
type Request = { id?: string; anchor?: string; position?: number };
type Reader = { page: Page; history: Destination[]; position: number };

const jumpTo = (article: HTMLElement | null, anchor: string) => {
  const target = Array.from(article?.querySelectorAll("[id]") ?? []).find((element) => element.id === anchor);
  target?.scrollIntoView({ block: "start" });
};

const App = () => {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [reader, setReader] = useState<Reader>();
  const [request, setRequest] = useState<Request>({});
  const [error, setError] = useState<{ message: string; retry?: () => void }>();
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const article = useRef<HTMLElement>(null);
  const scroll = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.lang = "zh-CN";
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(undefined);
    const read = async () => {
      if (!request.id) {
        const catalog = await execute<Catalog>(tools.catalog);
        if (!active) return;
        if (!catalog.entries.length) throw new Error("文档目录为空，请重新构建应用内置文档。");
        setEntries(catalog.entries);
        setRequest({ id: catalog.entries[0].id });
        return;
      }
      const { id, anchor, position } = request;
      const page = await execute<Page>(tools.read, { id });
      if (!active) return;
      // Commit a history change only after a successful read, including back/forward.
      setReader((previous) => {
        if (previous && position !== undefined) return { ...previous, page, position };
        const history = previous ? previous.history.slice(0, previous.position + 1) : [];
        history.push({ id, anchor });
        return { page, history, position: history.length - 1 };
      });
      setLoading(false);
      setMenuOpen(false);
    };
    read().catch((reason) => {
      if (active) {
        setLoading(false);
        setError({ message: errorText(reason), retry: () => setRequest({ ...request }) });
      }
    });
    return () => {
      active = false;
    };
  }, [request]);

  useLayoutEffect(() => {
    if (!reader) return;
    if (scroll.current) scroll.current.scrollTop = 0;
    article.current?.focus({ preventScroll: true });
    const anchor = reader.history[reader.position].anchor;
    if (anchor) jumpTo(article.current, anchor);
  }, [reader]);

  const followLink = async (event: MouseEvent<HTMLElement>) => {
    const link = event.target instanceof Element ? event.target.closest("a") : null;
    if (!link) return;
    event.preventDefault();
    if (link.dataset.doc) {
      setRequest({ id: link.dataset.doc, anchor: link.dataset.anchor });
    } else if (link.dataset.external) {
      try {
        await getApplicationHost().openExternal(link.href);
      } catch (reason) {
        setError({ message: `无法打开链接：${errorText(reason)}` });
      }
    }
  };

  const page = reader?.page;
  const index = entries.findIndex((entry) => entry.id === page?.id);
  const headings = page?.headings.filter(({ level }) => level === 2 || level === 3) ?? [];
  const move = (delta: number) => {
    if (!reader) return;
    const position = reader.position + delta;
    const target = reader.history[position];
    if (target) setRequest({ ...target, position });
  };

  return (
    <div className={menuOpen ? "docs-app menu-open" : "docs-app"}>
      <Sidebar
        entries={entries}
        current={page?.id}
        open={(id) => setRequest({ id })}
        setMenuOpen={setMenuOpen}
      />
      <main className="reading-pane">
        <header className="reader-toolbar">
          <button
            className="menu-toggle"
            aria-label="展开文档目录"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            目录
          </button>
          <button
            className="history-back"
            aria-label="返回上一阅读位置"
            disabled={!reader?.position}
            onClick={() => move(-1)}
          >
            ←
          </button>
          <button
            className="history-forward"
            aria-label="前往下一阅读位置"
            disabled={!reader || reader.position >= reader.history.length - 1}
            onClick={() => move(1)}
          >
            →
          </button>
          <span className="breadcrumb">
            {page ? `${page.group} / ${page.title}` : `${APP_DISPLAY_NAME} 文档`}
          </span>
          <span className="page-count">{index >= 0 && `${index + 1} / ${entries.length}`}</span>
        </header>
        <div className="reader-scroll" ref={scroll}>
          <div className="reading-grid">
            <div className="page-column">
              <div
                className="notice"
                role={error ? "alert" : "status"}
                aria-live="polite"
                hidden={!loading && !error}
              >
                {loading ? (request.id ? "正在加载文档…" : "正在加载文档目录…") : error?.message}
                {error?.retry && <button onClick={error.retry}>重试</button>}
              </div>
              {/* Only the offline book compiler renders Markdown. It strips raw HTML. */}
              <article
                className="prose"
                ref={article}
                aria-label="文档正文"
                tabIndex={-1}
                aria-busy={loading}
                onClick={followLink}
                dangerouslySetInnerHTML={{ __html: page?.html ?? "" }}
              />
              <nav className="page-navigation" aria-label="相邻文档">
                {index > 0 && (
                  <button onClick={() => setRequest({ id: entries[index - 1].id })}>
                    上一篇{"\n"}
                    {entries[index - 1].title}
                  </button>
                )}
                {index >= 0 && index < entries.length - 1 && (
                  <button onClick={() => setRequest({ id: entries[index + 1].id })}>
                    下一篇{"\n"}
                    {entries[index + 1].title}
                  </button>
                )}
              </nav>
            </div>
            <aside className="outline" aria-label="本页目录" hidden={!headings.length}>
              <strong>本页内容</strong>
              <nav>
                {headings.map((heading) => (
                  <button
                    key={heading.id}
                    style={{ paddingInlineStart: heading.level === 3 ? 20 : 8 }}
                    onClick={() => jumpTo(article.current, heading.id)}
                  >
                    {heading.title}
                  </button>
                ))}
              </nav>
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;
