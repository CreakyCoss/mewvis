import { useEffect, useRef, useState } from "react";
import type { TableSort } from "design-system/components/collection/data-table";

export const spaces = { personal: "个人", team: "团队" };
export const scopes = { all: "全部", ...spaces };
export type Scope = keyof typeof scopes;
export type Draft = { name: string; scope: keyof typeof spaces; description: string; favorite: boolean };
export type Library = Draft & {
  id: number;
  documents: number;
  updated: number;
  date: string;
  cover: "design" | "interview" | "idea" | "code" | "reading" | "reports" | "folder";
};

export const examples: Library[] = [
  {
    id: 1,
    name: "产品设计规范",
    scope: "team",
    documents: 128,
    updated: 6,
    date: "10 分钟前",
    cover: "design",
    description: "设计令牌、组件用法与界面交互规范。",
    favorite: true,
  },
  {
    id: 2,
    name: "用户访谈记录",
    scope: "team",
    documents: 43,
    updated: 5,
    date: "2 小时前",
    cover: "interview",
    description: "用户反馈、访谈纪要与体验改进建议。",
    favorite: false,
  },
  {
    id: 3,
    name: "写作灵感",
    scope: "personal",
    documents: 27,
    updated: 4,
    date: "昨天",
    cover: "idea",
    description: "随手记下的选题、片段和创意。",
    favorite: true,
  },
  {
    id: 4,
    name: "研发手册",
    scope: "team",
    documents: 86,
    updated: 3,
    date: "12 月 26 日",
    cover: "code",
    description: "项目约定、开发流程与技术文档。",
    favorite: false,
  },
  {
    id: 5,
    name: "阅读笔记",
    scope: "personal",
    documents: 52,
    updated: 2,
    date: "12 月 24 日",
    cover: "reading",
    description: "读书摘录、文章收藏与个人批注。",
    favorite: false,
  },
  {
    id: 6,
    name: "项目周报",
    scope: "team",
    documents: 18,
    updated: 1,
    date: "12 月 20 日",
    cover: "reports",
    description: "各项目的阶段成果和下周计划。",
    favorite: false,
  },
];

export const sortLabels = { name: "名称", documents: "文档数", updated: "最近更新" };
export type Sort = TableSort<keyof typeof sortLabels>;
export const initialSort: Sort = { column: "updated", direction: "descending" };
export const initialFilters = { query: "", scope: "all" as Scope, favorites: false };
export type Filters = typeof initialFilters;
export const rowKey = (item: Library) => item.id;
export const rowLabel = (item: Library) => item.name;

export function matches(item: Library, { scope, favorites, query }: Filters) {
  return (
    (scope === "all" || item.scope === scope) &&
    (!favorites || item.favorite) &&
    (item.name + " " + item.description).toLowerCase().includes(query.trim().toLowerCase())
  );
}

export function sortLibraries(items: readonly Library[], sort: Sort) {
  return [...items].sort((a, b) => {
    const by = sort.column;
    const delta = by === "name" ? a.name.localeCompare(b.name, "zh-CN") : a[by] - b[by];
    return sort.direction === "ascending" ? delta : -delta;
  });
}

export function validateName(name: string, libraries: Library[], id?: number) {
  if (!name.trim()) return "请输入知识库名称";
  return libraries.some((item) => item.id !== id && item.name.toLowerCase() === name.trim().toLowerCase())
    ? "已有同名知识库，请换个名称"
    : "";
}

export function useLibraries(empty = false) {
  const [items, setItems] = useState(empty ? [] : examples);
  const [filters, setFilters] = useState(initialFilters);
  const sequence = useRef(examples.length);
  const rows = items.filter((item) => matches(item, filters));

  function save(draft: Draft, current?: Library) {
    const updated = ++sequence.current;
    const saved: Library = {
      id: updated,
      documents: 0,
      cover: "folder",
      ...current,
      ...draft,
      updated,
      date: "刚刚",
      name: draft.name.trim(),
      description: draft.description.trim(),
    };
    setItems((list) => (current ? list.map((item) => (item.id === current.id ? saved : item)) : [saved, ...list]));
    if (!matches(saved, filters)) setFilters(initialFilters);
    return saved;
  }

  return {
    items,
    rows,
    filters,
    setFilters,
    save,
    resetFilters: () => setFilters(initialFilters),
    toggleFavorite: (id: number) =>
      setItems((list) => list.map((item) => (item.id === id ? { ...item, favorite: !item.favorite } : item))),
    remove: (ids: readonly number[]) => setItems((list) => list.filter((item) => !ids.includes(item.id))),
  };
}

export function useSimulatedSave() {
  const [pending, setPending] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );
  return {
    pending,
    save(onComplete: () => void) {
      if (timer.current !== null) return;
      setPending(true);
      timer.current = window.setTimeout(() => {
        timer.current = null;
        setPending(false);
        onComplete();
      }, 750);
    },
  };
}
