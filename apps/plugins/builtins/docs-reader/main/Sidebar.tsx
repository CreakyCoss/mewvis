import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { APP_DISPLAY_NAME } from "@mewvis/product-config";
import { tools, type Entry, type Search } from "./contracts";
import { execute, errorText } from "./client";

type SidebarProps = {
  entries: Entry[];
  current?: string;
  open(id: string): void;
  setMenuOpen(open: boolean): void;
};

export const Sidebar = ({ entries, current, open, setMenuOpen }: SidebarProps) => {
  const input = useRef<HTMLInputElement>(null);
  const chapters = useRef<HTMLElement>(null);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Search>();
  const [failure, setFailure] = useState("");
  const [attempt, setAttempt] = useState(0);

  const groups = useMemo(() => {
    const result = new Map<string, Entry[]>();
    for (const entry of entries) {
      if (!result.has(entry.group)) result.set(entry.group, []);
      result.get(entry.group)!.push(entry);
    }
    return Array.from(result);
  }, [entries]);

  useLayoutEffect(() => {
    const group = chapters.current?.querySelector('[aria-current="page"]')?.closest("details");
    if (group) group.open = true;
  }, [current]);

  useEffect(() => {
    const shortcuts = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setMenuOpen(true);
        requestAnimationFrame(() => input.current?.focus());
      }
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", shortcuts);
    return () => document.removeEventListener("keydown", shortcuts);
  }, [setMenuOpen]);

  useEffect(() => {
    setFound(undefined);
    setFailure("");
    if (!query) return;
    let active = true;
    const timer = setTimeout(() => {
      execute<Search>(tools.search, { query }).then(
        (result) => {
          if (active) setFound(result);
        },
        (reason) => {
          if (active) setFailure(errorText(reason));
        },
      );
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, attempt]);

  return (
    <aside className="sidebar" aria-label="文档导航">
      <header className="brand">
        <strong>
          {APP_DISPLAY_NAME}
          <span>文档中心</span>
        </strong>
        <span className="language">简体中文</span>
      </header>
      <div className="search-box">
        <label htmlFor="docs-search">搜索文档</label>
        <input
          ref={input}
          id="docs-search"
          type="search"
          maxLength={200}
          placeholder="搜索标题、内容或 API…"
          autoComplete="off"
          onChange={(event) => setQuery(event.target.value.trim())}
        />
        <span className="hint">⌘ / Ctrl K</span>
      </div>
      <div className="search-status" role="status" aria-live="polite">
        {query &&
          (failure ? (
            <>
              搜索失败：{failure}
              <button onClick={() => setAttempt(attempt + 1)}>重试</button>
            </>
          ) : !found ? (
            "正在搜索…"
          ) : found.total ? (
            `找到 ${found.total} 篇文档${found.total > 30 ? "，显示前 30 篇" : ""}`
          ) : (
            "没有找到文档，试试其他关键词。"
          ))}
      </div>
      <nav ref={chapters} className="chapter-list" aria-label="章节目录" hidden={!!query}>
        {groups.map(([group, pages]) => (
          <details key={group} className="chapter" open>
            <summary>{group}</summary>
            {pages.map((entry) => (
              <button
                key={entry.id}
                className="chapter-link"
                data-page={entry.id}
                aria-current={entry.id === current ? "page" : undefined}
                style={{ paddingInlineStart: 16 + entry.depth * 14 }}
                onClick={() => open(entry.id)}
              >
                {entry.title}
              </button>
            ))}
          </details>
        ))}
      </nav>
      <nav className="search-results" aria-label="搜索结果" hidden={!query}>
        {found?.results.map((result) => (
          <button key={result.id} className="search-result" onClick={() => open(result.id)}>
            <strong>{result.title}</strong>
            <small>{result.group}</small>
            <span>{result.excerpt}</span>
          </button>
        ))}
      </nav>
      <footer className="sidebar-footer">中文文档 · 随应用离线提供</footer>
    </aside>
  );
};
