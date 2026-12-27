import { useEffect, useRef, useState, useCallback } from "react";
import type { PageLoader } from "./helpers.js";

export function useLoad<T>(
  loader: ((signal: AbortSignal) => Promise<T>) | undefined,
  version = 0,
) {
  const previousLoader = useRef(loader);
  const [state, setState] = useState<{
    data?: T;
    pending: boolean;
    error?: unknown;
  }>({ pending: Boolean(loader) });
  useEffect(() => {
    const controller = new AbortController();
    // Keep the open document visible during background refreshes of the same resource.
    const refreshing = loader && previousLoader.current === loader;
    previousLoader.current = loader;
    setState((old) =>
      refreshing && old.data !== undefined
        ? { data: old.data, pending: true }
        : { pending: Boolean(loader) },
    );
    if (loader)
      void loader(controller.signal).then(
        (data) => {
          if (!controller.signal.aborted) setState({ data, pending: false });
        },
        (error: unknown) => {
          if (!controller.signal.aborted) setState({ pending: false, error });
        },
      );
    return () => controller.abort();
  }, [loader, version]);
  return state;
}

export function usePages<T>(
  loader: PageLoader<T> | undefined,
  version: number,
  maxPageSize = 100,
  { preservePages = false } = {},
) {
  const loadedPages = useRef(1);
  const [items, setItems] = useState<readonly T[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  // A changed request is pending immediately. The previous page cannot rule out
  // a newly created library while its refreshed listing is still on the way.
  const [settled, setSettled] = useState<{
    loader: PageLoader<T>;
    version: number;
  }>();
  const pending =
    !!loader && (settled?.loader !== loader || settled.version !== version);
  const [error, setError] = useState<unknown>();
  const generation = useRef(0);
  const previousLoader = useRef(loader);
  const current = useRef<AbortController | undefined>(undefined);
  useEffect(() => {
    const epoch = ++generation.current;
    const controller = new AbortController();
    current.current = controller;
    if (previousLoader.current !== loader || !loader) {
      loadedPages.current = 1;
      setItems([]);
      setCursor(null);
    }
    previousLoader.current = loader;
    setError(undefined);
    setSettled(undefined);
    async function reload(load: PageLoader<T>) {
      const limit = Math.min(100, maxPageSize);
      const count = preservePages ? loadedPages.current : 1;
      try {
        // Cursors are opaque. Replay the loaded pages and replace the list atomically.
        let page = await load({ limit }, controller.signal);
        const next = [...page.items];
        let depth = 1;
        while (depth < count && page.nextCursor && !controller.signal.aborted) {
          page = await load(
            { limit, cursor: page.nextCursor },
            controller.signal,
          );
          next.push(...page.items);
          depth++;
        }
        if (controller.signal.aborted || epoch !== generation.current) return;
        loadedPages.current = depth;
        setItems(next);
        setCursor(page.nextCursor);
      } catch (reason) {
        if (!controller.signal.aborted && epoch === generation.current)
          setError(reason);
      } finally {
        if (!controller.signal.aborted && epoch === generation.current)
          setSettled({ loader: load, version });
      }
    }
    if (loader) void reload(loader);
    return () => {
      controller.abort();
      current.current?.abort();
    };
  }, [loader, version, maxPageSize, preservePages]);
  const more = useCallback(async () => {
    if (!loader || !cursor || pending) return;
    const epoch = generation.current;
    const controller = new AbortController();
    current.current = controller;
    setSettled(undefined);
    setError(undefined);
    try {
      const page = await loader(
        { limit: Math.min(100, maxPageSize), cursor },
        controller.signal,
      );
      if (!controller.signal.aborted && epoch === generation.current) {
        loadedPages.current++;
        setItems((old) => [...old, ...page.items]);
        setCursor(page.nextCursor);
      }
    } catch (reason) {
      if (!controller.signal.aborted && epoch === generation.current)
        setError(reason);
    } finally {
      if (epoch === generation.current) setSettled({ loader, version });
    }
  }, [cursor, loader, pending, maxPageSize, version]);
  useEffect(() => () => current.current?.abort(), []);
  return { items, pending, error, hasMore: cursor !== null, more };
}
