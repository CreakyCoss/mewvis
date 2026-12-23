import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Input } from "design-system/components/ui/input";
import { FileText, Search, SearchX, X } from "lucide-react";
import { sampleDocuments } from "./sample-documents.js";
import { createSampleSearch, sampleQueries } from "./sample-search.js";

// Merge overlapping CJK bigrams and keep identifiers on word boundaries.
function highlight(text: string, terms: string[]) {
  if (!terms.length) return text;
  const words = terms.map((word) =>
    /^[\w-]+$/.test(word) ? "\\b" + word + "\\b" : word,
  );
  const pattern = new RegExp("(?=(" + words.join("|") + "))", "giu");
  const ranges: { start: number; end: number }[] = [];
  for (const match of text.matchAll(pattern)) {
    const start = match.index;
    const end = start + match[1]!.length;
    const last = ranges.at(-1);
    if (last && last.end >= start) last.end = Math.max(last.end, end);
    else ranges.push({ start, end });
  }
  const result = [];
  let offset = 0;
  for (const { start, end } of ranges) {
    result.push(
      text.slice(offset, start),
      <mark key={start}>{text.slice(start, end)}</mark>,
    );
    offset = end;
  }
  return [...result, text.slice(offset)];
}

/** Local, read-only tour. It does not require or configure a service. */
export function KnowledgeSample() {
  const [query, setQuery] = useState("");
  const [selected, select] = useState("");
  const search = useMemo(createSampleSearch, []);
  const { hits, terms } = search(query);
  const current = hits.find((d) => d.title === selected) ?? hits[0];
  const reader = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const changeQuery = (value: string) => {
    setQuery(value);
    select("");
  };
  const clear = () => {
    changeQuery("");
    input.current?.focus();
  };
  useLayoutEffect(() => {
    const article = reader.current;
    if (!article) return;
    article.scrollTop = 0;
    const first = article.querySelector("mark");
    if (!first) return;
    const bounds = article.getBoundingClientRect();
    if (first.getBoundingClientRect().bottom > bounds.bottom) {
      const section = first.closest("section") ?? first;
      article.scrollTop = section.getBoundingClientRect().top - bounds.top - 16;
    }
  }, [current, query]);

  return (
    <div className="knowledge-sample">
      <div className="sample-query">
        <Search size={16} aria-hidden />
        <Input
          ref={input}
          type="search"
          value={query}
          aria-label="搜索示例文档"
          placeholder="输入问题、关键词或错误码"
          maxLength={512}
          onChange={(e) => changeQuery(e.target.value)}
        />
        {query && (
          <button type="button" aria-label="清空检索" onClick={clear}>
            <X size={15} />
          </button>
        )}
      </div>
      <div className="sample-queries">
        <span>试试</span>
        {sampleQueries.map((question) => (
          <button
            type="button"
            key={question}
            aria-pressed={query === question}
            onClick={() => changeQuery(question)}
          >
            {question}
          </button>
        ))}
      </div>
      {current ? (
        <div className="sample-reader">
          <div className="sample-sidebar">
            <div role="status">
              {query.trim() ? "匹配文档" : "全部文档"}
              <span>
                {query.trim() ? hits.length + " / " : ""}
                {sampleDocuments.length}
              </span>
            </div>
            <div className="sample-results" key={query}>
              {hits.map((d) => (
                <button
                  type="button"
                  key={d.title}
                  aria-pressed={d === current}
                  onClick={() => select(d.title)}
                >
                  <FileText size={15} />
                  {d.title}
                </button>
              ))}
            </div>
          </div>
          <article ref={reader} aria-label={current.title}>
            <h2>{highlight(current.title, terms)}</h2>
            {current.sections.map(([title, text]) => (
              <section key={title}>
                <h3>{highlight(title, terms)}</h3>
                <p>{highlight(text, terms)}</p>
              </section>
            ))}
          </article>
        </div>
      ) : (
        <div className="sample-empty" role="status">
          <SearchX size={26} />
          <strong>没有找到匹配的示例文档</strong>
          <span>换个关键词，或试试上面的问题。</span>
          <button type="button" onClick={clear}>
            查看全部文档
          </button>
        </div>
      )}
    </div>
  );
}
