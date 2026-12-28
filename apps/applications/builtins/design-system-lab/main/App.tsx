import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getApplicationHost } from "@mewvis/app-sdk/browser";
import { productId } from "@mewvis/product-config";
import { AppearanceScope } from "design-system/components/appearance-scope";
import { normalizeAppearance, sameAppearance, type AppearanceSettings } from "design-system/lib/appearance";
import { useNotebookPreview } from "design-system/preview";
import { resolvePreview } from "./appearance";
import { pages, type Page } from "./catalog";
import { useSamples } from "./samples";
import { CopyFeedback, Navigate, useMedia } from "./ui";
import { Navigation, Toolbar, Editor } from "./Navigation";
import { ColorGuide } from "./Colors";
import { MotionGuide, ShapeGuide, SpacingGuide, TypeGuide } from "./Foundations";
import { Compare, Components, Overview } from "./Examples";
import "./styles.css";

const readHost = () => getApplicationHost().getHost();

function useHostTheme() {
  const [host, setHost] = useState(readHost);
  useEffect(() => {
    // Development hosts can mutate the same info object in place.
    const update = () => {
      const info = readHost();
      setHost(info && { ...info });
    };
    const events = [productId(":ready"), productId(":theme")];
    events.forEach((event) => window.addEventListener(event, update));
    update();
    return () => events.forEach((event) => window.removeEventListener(event, update));
  }, []);
  return host;
}

export default function App() {
  const host = useHostTheme();
  const [page, setPage] = useState<Page>("home");
  const [draft, setDraft] = useState<AppearanceSettings | null>(null);
  const [editing, setEditing] = useState(false);
  const main = useRef<HTMLElement>(null);
  const wide = useMedia("(min-width: 1120px)");
  const model = useNotebookPreview("library");
  useEffect(() => {
    const saved = host?.appearance?.applied;
    if (draft && saved && sameAppearance(draft, normalizeAppearance(saved))) setDraft(null);
  }, [draft, host]);
  const preview = useMemo(() => resolvePreview(host, draft), [host, draft]);
  const pair = useSamples(preview);
  const scheme = preview.settings.scheme;
  const mode = scheme === "system" ? (host?.appearance?.systemMode ?? host?.theme ?? "light") : scheme;
  const appearance = preview[mode];
  const editor = {
    settings: preview.settings,
    setDraft,
    appearance,
    followsHost: !draft,
    dirty: draft !== null,
    reset() {
      setDraft(null);
    },
  };
  const close = () => {
    setEditing(false);
    document.getElementById("lab-adjust")?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!editing || !wide) return;
    const onEscape = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !document.querySelector('[role="dialog"],[role="listbox"],[role="menu"]')
      )
        close();
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [editing, wide]);
  useLayoutEffect(() => {
    main.current?.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [page]);

  if (!pair) return null;
  const samples = pair[mode];
  const content = () => {
    switch (page) {
      case "home":
        return <Overview model={model} mode={mode} pair={pair} />;
      case "colors":
        return <ColorGuide pair={pair} mode={mode} />;
      case "type":
        return <TypeGuide samples={samples} />;
      case "space":
        return <SpacingGuide samples={samples} />;
      case "shape":
        return <ShapeGuide samples={samples} />;
      case "motion":
        return <MotionGuide samples={samples} />;
      case "components":
        return <Components model={model} />;
    }
  };

  return (
    <Navigate.Provider
      value={(next) => {
        if (next === page) main.current?.scrollTo(0, 0);
        else setPage(next);
      }}
    >
      <CopyFeedback appearance={appearance}>
        <div
          className="lab-root"
          data-window-controls={host?.viewport ? "" : undefined}
          data-mixed-theme={host?.theme && host.theme !== mode ? "" : undefined}
        >
          <AppearanceScope appearance={appearance} className="lab-rail">
            <Navigation page={page} />
          </AppearanceScope>
          <div className="flex min-w-0 flex-1 flex-col">
            <AppearanceScope appearance={appearance} className="shrink-0">
              <Toolbar
                {...editor}
                page={page}
                scheme={scheme}
                hasSystemMode={Boolean(host?.appearance)}
                setScheme={(scheme) => setDraft({ ...preview.settings, scheme })}
                wide={wide}
                editing={editing}
                setEditing={setEditing}
              />
            </AppearanceScope>
            <div className="flex min-h-0 flex-1">
              <main
                ref={main}
                aria-label={pages[page].label}
                tabIndex={-1}
                className="min-w-0 flex-1 overflow-auto overscroll-contain outline-none"
                style={{ backgroundColor: samples.color.card }}
              >
                {page === "compare" ? (
                  <Compare
                    model={model}
                    mode={mode}
                    preview={preview}
                    pair={pair}
                    hostMode={draft || host?.appearance ? null : (host?.theme ?? null)}
                  />
                ) : (
                  <AppearanceScope appearance={appearance} className="lab-page @container/lab bg-card">
                    {content()}
                  </AppearanceScope>
                )}
              </main>
              {editing && wide && (
                <AppearanceScope appearance={appearance} className="lab-editor" role="region" aria-label="试调样式">
                  <Editor {...editor} close={close} />
                </AppearanceScope>
              )}
            </div>
          </div>
        </div>
      </CopyFeedback>
    </Navigate.Provider>
  );
}
