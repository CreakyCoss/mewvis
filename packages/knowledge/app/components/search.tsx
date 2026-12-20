import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  ArrowUpRight,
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
import type { KnowledgeWorkspace } from "../pages/workspace.js";
import { KnowledgeSelect } from "./layers.js";
import { KnowledgeWelcome } from "./welcome.js";
import { locationText, modeLabels } from "./helpers.js";

export function SearchBox({
  workspace: w,
  compact = false,
}: {
  workspace: KnowledgeWorkspace;
  compact?: boolean;
}) {
  const canSearch = w.can("search");
  const modes = w.base!.capabilities.searchModes;
  const hasMode = canSearch && modes.length > 0;
  return (
    <>
      <form
        className={compact ? "knowledge-filter" : "knowledge-query"}
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSearch) void w.search();
        }}
      >
        <Search size={compact ? 16 : 20} />
        <Input
          aria-label={canSearch ? "检索问题" : "搜索文档"}
          data-knowledge-query=""
          placeholder={
            compact ? (canSearch ? "搜索文档或正文" : "搜索文档") : "输入关键词"
          }
          value={w.query}
          maxLength={8192}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape" && w.query) {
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
            onClick={(event) => {
              event.currentTarget.form?.querySelector("input")?.focus();
              w.resetSearch();
            }}
          >
            <X />
          </Button>
        ) : (
          <kbd>{/Mac/.test(navigator.platform) ? "⌘" : "Ctrl"} K</kbd>
        )}
        {!compact && (
          <Button disabled={!w.query.trim() || w.searching} type="submit">
            {w.searching ? "检索中…" : "检索"}
            <CornerDownLeft />
          </Button>
        )}
      </form>
      {((compact && w.query.trim() && canSearch) || (!compact && hasMode)) && (
        <div className="knowledge-search-options">
          {hasMode && (
            <KnowledgeSelect
              label="检索方式"
              value={w.mode}
              onChange={(v) => w.setMode(v as KnowledgeSearchMode)}
              options={Array.from(new Set(["auto", ...modes]), (value) => ({
                value,
                label: modeLabels[value] ?? value,
              }))}
            />
          )}
          {compact && (
            <Button
              variant="outline"
              size="sm"
              disabled={w.searching}
              onClick={() => void w.search()}
            >
              {w.searching ? "检索中…" : "检索正文"}
              <CornerDownLeft />
            </Button>
          )}
        </div>
      )}
    </>
  );
}

function highlight(text: string, query: string) {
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
  return text
    .split(new RegExp("(" + pattern + ")", "ig"))
    .map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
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
export function SearchResults({
  workspace: w,
  locate,
  compact = false,
}: {
  workspace: KnowledgeWorkspace;
  locate: (hit: KnowledgeSearchHit) => void;
  compact?: boolean;
}) {
  const [source, setSource] = useState("*");
  if (w.searching) return <p role="status">正在检索…</p>;
  if (!w.result) return null;
  const { diagnostics, hits } = w.result;
  const sources = new Map(hits.map((hit) => [sourceKey(hit), hit.title]));
  const filtered =
    source === "*" ? hits : hits.filter((hit) => source === sourceKey(hit));
  return (
    <section
      className={"knowledge-results" + (compact ? " is-compact" : "")}
      aria-label="检索结果"
    >
      <div className="knowledge-search-summary" role="status">
        <span title={Math.round(diagnostics.elapsedMs) + " 毫秒"}>
          <strong>「{w.submitted}」</strong>共 {filtered.length} 个片段
        </span>
        {!compact && sources.size > 1 && (
          <KnowledgeSelect
            label="按来源筛选"
            value={source}
            onChange={setSource}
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
      {filtered.map((hit) => {
        const readable = hit.documentId && w.can("documents.get");
        const excerpt = (
          <>
            <span className="knowledge-hit-heading">
              <FileText size={16} />
              <strong>{hit.title}</strong>
            </span>
            <small>{locationText(hit)}</small>
            <span className="knowledge-hit-text">
              {highlight(hit.text, w.submitted)}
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
              <button onClick={() => locate(hit)}>
                {excerpt}
                <span className="knowledge-locate">
                  {hit.location?.characters ? "定位到原文" : "打开文档"}{" "}
                  <ArrowUpRight size={14} />
                </span>
              </button>
            ) : (
              excerpt
            )}
            {(!compact || !readable) && <CopySnippet text={hit.text} />}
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
  locate: (hit: KnowledgeSearchHit) => void;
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
