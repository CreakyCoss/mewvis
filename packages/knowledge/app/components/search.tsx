import {
  useState,
  useEffect,
  useMemo,
  useRef,
  useId,
  type ReactNode,
} from "react";
import {
  ArrowUpRight,
  BookOpenText,
  Check,
  Copy,
  CornerDownLeft,
  FileText,
  Info,
  LockKeyhole,
  Search,
  X,
} from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { Input } from "design-system/components/ui/input";
import type {
  KnowledgeSearchHit,
  KnowledgeSearchMode,
} from "@mewvis/knowledge-sdk";
import { createSearchEvidence } from "../excerpts.js";
import type { KnowledgeWorkspace } from "../pages/workspace.js";
import { KnowledgeSelect, KnowledgeDialog } from "./layers.js";
import { KnowledgeWelcome } from "./welcome.js";
import { locationText, modeLabels } from "./helpers.js";

function Shortcut() {
  return <kbd>{/Mac/.test(navigator.platform) ? "⌘" : "Ctrl"} K</kbd>;
}

function SearchBox({
  workspace: w,
  formId,
}: {
  workspace: KnowledgeWorkspace;
  formId?: string;
}) {
  const reader = !!formId;
  const input = useRef<HTMLInputElement>(null);
  const modes = w.base!.capabilities.searchModes;
  const options = modes.length > 0 && (
    <KnowledgeSelect
      label="检索方式"
      value={w.mode}
      onChange={(value) => w.setMode(value as KnowledgeSearchMode)}
      options={Array.from(new Set(["auto", ...modes]), (value) => ({
        value,
        label: modeLabels[value] ?? value,
      }))}
    />
  );
  return (
    <>
      <form
        id={formId}
        className="knowledge-query"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          // The submit button becomes disabled while loading. Keep Escape in the dialog.
          input.current?.focus({ preventScroll: true });
          if (!w.searching) void w.search();
        }}
      >
        <Search size={20} />
        <Input
          ref={input}
          aria-label="检索问题"
          data-knowledge-query=""
          placeholder={reader ? "输入关键词，检索库内正文" : "输入关键词"}
          value={w.query}
          maxLength={8192}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) {
              event.stopPropagation();
              return;
            }
            if (!reader && event.key === "Escape" && w.query) {
              event.stopPropagation();
              w.resetSearch();
            }
          }}
          onChange={(event) =>
            event.target.value
              ? w.setQuery(event.target.value)
              : w.resetSearch()
          }
        />
        {w.query ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="清空检索"
            onClick={() => {
              input.current?.focus();
              w.resetSearch();
            }}
          >
            <X />
          </Button>
        ) : (
          !reader && <Shortcut />
        )}
        {reader && options}
        <Button disabled={!w.query.trim() || w.searching} type="submit">
          {w.searching ? "检索中…" : "检索"}
          <CornerDownLeft />
        </Button>
      </form>
      {!reader && options && (
        <div className="knowledge-search-options">{options}</div>
      )}
    </>
  );
}

type ReaderSearchProps = {
  workspace: KnowledgeWorkspace;
  locate: KnowledgeWorkspace["locate"];
};

export function ReaderSearch({ workspace: w, locate }: ReaderSearchProps) {
  const formId = useId();
  const open = w.dialog?.kind === "search";
  const results = useRef<HTMLDivElement>(null);
  const term = w.query.trim();
  const submitted = !!w.submitted && term === w.submitted;
  const matching =
    open && !submitted
      ? w.documents.items
          .filter((item) =>
            item.title.toLowerCase().includes(term.toLowerCase()),
          )
          .slice(0, 5)
      : [];

  useEffect(() => {
    if (!open) return;
    results.current
      ?.querySelector(".knowledge-hit.is-selected")
      ?.scrollIntoView({ block: "nearest" });
  }, [open]);

  const choose: KnowledgeWorkspace["locate"] = (target) => {
    w.setDialog(undefined);
    locate(target);
  };
  return (
    <>
      <button
        className="knowledge-search-launch"
        aria-haspopup="dialog"
        aria-label="检索知识库"
        title="检索知识库"
        onClick={() => w.setDialog({ kind: "search" })}
      >
        <Search size={16} />
        <span>{term || "检索知识库"}</span>
        {submitted && w.result && <small>{w.result.hits.length} 个片段</small>}
        <Shortcut />
      </button>
      {open && (
        <KnowledgeDialog
          className="knowledge-reader-search"
          onClose={() => w.setDialog(undefined)}
          title={
            <>
              <BookOpenText size={18} />
              检索知识库<small title={w.base!.name}>{w.base!.name}</small>
            </>
          }
        >
          <SearchBox workspace={w} formId={formId} />
          <div
            className="knowledge-search-body"
            ref={results}
            key={w.submitted}
          >
            {submitted ? (
              <SearchResults workspace={w} locate={choose} preview />
            ) : (
              <div className="knowledge-search-files">
                {term && (
                  <button
                    type="submit"
                    form={formId}
                    disabled={w.searching}
                    className="knowledge-search-command"
                  >
                    <Search size={17} />
                    <span>在正文中检索「{term}」</span>
                    <CornerDownLeft size={15} />
                  </button>
                )}
                {matching.length > 0 && (
                  <p>{term ? "匹配的文档名" : "库内文档"}</p>
                )}
                {matching.map((item) => (
                  <button key={item.id} onClick={() => choose(item.id)}>
                    <FileText size={17} />
                    <span>{highlight(item.title, w.query)}</span>
                    <ArrowUpRight size={15} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </KnowledgeDialog>
      )}
    </>
  );
}

function highlight(text: string, query: string, preview = false) {
  const terms = query
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 24)
    .sort((a, b) => b.length - a.length);
  if (!terms.length) return text;
  const pattern = terms
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  const parts = text.split(new RegExp("(" + pattern + ")", "ig"));
  // Keep the first match visible even within a long paragraph.
  if (preview && parts.length > 1) {
    const prefix = Array.from(parts[0]!.replace(/\s+/g, " "));
    parts[0] =
      prefix.length > 24 ? "…" + prefix.slice(-20).join("") : prefix.join("");
  }
  return parts.map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}
function CopySnippet({ text }: { text: string }) {
  const [state, setState] = useState("复制");
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState("已复制");
        } catch {
          setState("复制失败");
        }
        setTimeout(() => setState("复制"), 1800);
      }}
    >
      {state === "已复制" ? <Check /> : <Copy />}
      {state}
    </Button>
  );
}
function sourceKey(hit: KnowledgeSearchHit) {
  return hit.documentId ? "id:" + hit.documentId : "title:" + hit.title;
}
function SearchResults({
  workspace: w,
  locate,
  preview = false,
}: ReaderSearchProps & { preview?: boolean }) {
  const source = w.sourceFilter;
  const canRead = w.can("documents.get");
  const results = useMemo(() => {
    const select = createSearchEvidence(w.submitted);
    return (w.result?.hits ?? []).map((hit) => ({
      hit,
      target: canRead ? select(hit) : hit,
    }));
  }, [w.result, w.submitted, canRead]);
  if (w.searching)
    return (
      <p className="knowledge-query-hint" role="status">
        正在检索…
      </p>
    );
  if (w.searchError)
    return (
      <p className="knowledge-query-hint knowledge-error" role="alert">
        {w.searchError}
      </p>
    );
  if (!w.result) return null;
  const { diagnostics, hits } = w.result;
  const sources = new Map(hits.map((hit) => [sourceKey(hit), hit.title]));
  const filtered =
    source === "*"
      ? results
      : results.filter(({ hit }) => source === sourceKey(hit));
  return (
    <section className="knowledge-results" aria-label="检索结果">
      <div className="knowledge-search-summary" role="status">
        <span title={Math.round(diagnostics.elapsedMs) + " 毫秒"}>
          <strong>「{w.submitted}」</strong>共 {filtered.length} 个片段
        </span>
        {sources.size > 1 && (
          <KnowledgeSelect
            label="按来源筛选"
            value={source}
            onChange={w.setSourceFilter}
            options={[
              { value: "*", label: "全部来源 · " + sources.size },
              ...Array.from(sources, ([value, label]) => ({ value, label })),
            ]}
          />
        )}
      </div>
      {diagnostics.warnings.map((warning, i) => (
        <p className="knowledge-warning" key={i}>
          {warning.message}
        </p>
      ))}
      {diagnostics.status === "partial" && (
        <p className="knowledge-warning">
          部分知识库未能完成检索，请检查服务状态。
        </p>
      )}
      {!hits.length && (
        <div className="knowledge-no-results">
          <Search />
          <h3>没有找到相关片段</h3>
          <p>试试更短的关键词，或换一种说法。</p>
        </div>
      )}
      {filtered.map(({ hit, target }) => {
        const readable = !!hit.documentId && canRead;
        const clipped =
          (target.location?.characters?.start ?? 0) >
          (hit.location?.characters?.start ?? 0);
        const excerpt = (
          <>
            <span className="knowledge-hit-heading">
              <FileText size={16} />
              <strong>{hit.title}</strong>
            </span>
            <small>{locationText(target)}</small>
            <span className="knowledge-hit-text">
              {highlight(
                (clipped ? "…" : "") + target.text,
                w.submitted,
                preview && readable,
              )}
            </span>
          </>
        );
        return (
          <article
            key={hit.id}
            className={
              "knowledge-hit" +
              (w.evidence?.id === hit.id ? " is-selected" : "")
            }
          >
            {readable ? (
              <button onClick={() => locate(target)}>
                {excerpt}
                <span className="knowledge-locate">
                  {hit.location?.characters ? "定位到原文" : "打开文档"}{" "}
                  <ArrowUpRight size={14} />
                </span>
              </button>
            ) : (
              excerpt
            )}
            <CopySnippet text={hit.text} />
          </article>
        );
      })}
    </section>
  );
}

export function SearchPage({
  workspace: w,
  picker,
  actions,
  locate,
}: {
  workspace: KnowledgeWorkspace;
  picker: ReactNode;
  actions: ReactNode;
  locate: KnowledgeWorkspace["locate"];
}) {
  const landing = !w.submitted;
  const root = useRef<HTMLDivElement>(null);
  const previous = useRef(landing);
  useEffect(() => {
    if (previous.current !== landing)
      root.current
        ?.querySelector<HTMLInputElement>("[data-knowledge-query]")
        ?.focus({ preventScroll: true });
    previous.current = landing;
  }, [landing]);
  const base = w.base!;
  const suggestions = Array.from(
    new Set(
      Array.from(
        base.description?.matchAll(/「([^」\n]{1,16})」/g) ?? [],
        (m) => m[1]!,
      ),
    ),
  ).slice(0, 4);
  const search = <SearchBox workspace={w} />;
  return (
    <div
      ref={root}
      className={"knowledge-lookup" + (landing ? " is-landing" : "")}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented && !landing)
          w.resetSearch();
      }}
    >
      <div className="knowledge-topline">
        {picker}
        {actions}
        {!w.can("documents.get") && !w.canImport() && (
          <details className="knowledge-permissions">
            <summary>
              <LockKeyhole size={14} />
              仅检索
              <Info size={14} />
            </summary>
            <p>
              此知识库仅开放检索。可以查看和复制返回的片段，无法浏览文档列表或打开全文。
            </p>
          </details>
        )}
      </div>
      {landing ? (
        <KnowledgeWelcome
          stage="search"
          title="知识库检索"
          subtitle={`输入关键词，查找「${base.name}」中的相关片段。`}
        >
          {search}
          {!!suggestions.length && (
            <div className="knowledge-suggestions">
              试试
              {suggestions.map((q) => (
                <Button
                  key={q}
                  size="sm"
                  variant="outline"
                  onClick={() => void w.search(q)}
                >
                  {q}
                  <ArrowUpRight />
                </Button>
              ))}
            </div>
          )}
        </KnowledgeWelcome>
      ) : (
        <div className="knowledge-lookup-body">
          <div className="knowledge-lookup-bar">{search}</div>
          <SearchResults workspace={w} locate={locate} key={w.submitted} />
        </div>
      )}
    </div>
  );
}
