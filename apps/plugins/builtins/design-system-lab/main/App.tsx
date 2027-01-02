import { useEffect, useMemo, useState } from "react";
import { appearance as hostAppearance, getApplicationHost } from "@mewvis/plugin-sdk/browser";
import { AppearanceScope } from "design-system/components/appearance-scope";
import { normalizeAppearance, sameAppearance, type AppearanceSettings } from "design-system/lib/appearance";
import { useNotebookPreview } from "design-system/preview";
import { resolvePreview } from "./appearance";
import { pages } from "./catalog";
import { useLabNavigation } from "./useLabNavigation";
import { useSamples } from "./samples";
import { CopyFeedback, Navigate, useMedia } from "./ui";
import { Navigation, PageHeading, PreviewTools, Editor } from "./Navigation";
import { ColorGuide } from "./Colors";
import { MotionGuide, ShapeGuide, SpacingGuide, TypeGuide } from "./Foundations";
import { Toaster } from "design-system/components/ui/sonner";
import { FoundationOverview } from "./Examples";
import { ComponentDetail } from "./library/Components";
import { Browse, FoundationLinks } from "./Browse";
import { PageTitle } from "./Showcase";
import { Patterns } from "./patterns/Patterns";
import "./styles.css";

export default function App() {
  const [host, setHost] = useState(hostAppearance.get);
  useEffect(() => hostAppearance.subscribe(setHost), []);
  const navigation = useLabNavigation();
  const { page, main } = navigation;
  const [draft, setDraft] = useState<AppearanceSettings | null>(null);
  const [editing, setEditing] = useState(false);
  const wide = useMedia("(min-width: 1120px)");
  const model = useNotebookPreview("library");
  useEffect(() => {
    const saved = host?.applied;
    if (draft && saved && sameAppearance(draft, normalizeAppearance(saved))) setDraft(null);
  }, [draft, host]);
  const preview = useMemo(() => resolvePreview(host, draft), [host, draft]);
  const pair = useSamples(preview);
  const scheme = preview.settings.scheme;
  const mode = scheme === "system" ? (host?.systemMode ?? host?.theme ?? "light") : scheme;
  const appearance = preview[mode];
  const editor = {
    settings: preview.settings,
    setDraft,
    appearance,
    dirty: draft !== null,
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
        !document.querySelector('[role="dialog"],[role="alertdialog"],[role="listbox"],[role="menu"]')
      )
        close();
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [editing, wide]);

  if (!pair) return null;
  const samples = pair[mode];
  const content = () => {
    switch (page) {
      case "home":
      case "search":
        return <Browse navigation={navigation} />;
      case "foundations":
        return (
          <>
            <div className="lab-block">
              <FoundationLinks navigation={navigation} />
            </div>
            <FoundationOverview model={model} mode={mode} pair={pair} />
          </>
        );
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
        return navigation.item ? (
          <>
            <ComponentDetail
              key={navigation.item.id}
              item={navigation.item}
              scene={navigation.scene}
              setScene={navigation.setScene}
            />
            <Toaster theme={mode} position="bottom-center" closeButton richColors duration={2400} />
          </>
        ) : (
          <Browse navigation={navigation} />
        );
      case "patterns":
        if (!navigation.pattern) return <Browse navigation={navigation} />;
        return (
          <Patterns
            key={navigation.pattern.id}
            pattern={navigation.pattern}
            navigation={navigation}
            settings={preview.settings}
            systemMode={host?.systemMode ?? host?.theme ?? "light"}
          />
        );
    }
  };

  return (
    <Navigate.Provider value={navigation.navigate}>
      <CopyFeedback appearance={appearance}>
        <div
          className="lab-root"
          data-window-controls={getApplicationHost().getHost()?.viewport ? "" : undefined}
          data-mixed-theme={host?.theme && host.theme !== mode ? "" : undefined}
        >
          <AppearanceScope appearance={appearance} className="lab-rail">
            <Navigation navigation={navigation} />
            <PreviewTools
              {...editor}
              pair={pair}
              hasSystemMode={Boolean(host?.systemMode)}
              wide={wide}
              editing={editing}
              setEditing={setEditing}
            />
          </AppearanceScope>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <AppearanceScope appearance={appearance} className="shrink-0">
              <PageHeading navigation={navigation} />
            </AppearanceScope>
            <div className="flex min-h-0 flex-1">
              <main
                ref={main}
                aria-label={pages[page].label}
                tabIndex={-1}
                className="min-w-0 flex-1 overflow-auto overscroll-contain outline-none"
                style={{ backgroundColor: samples.color.card }}
              >
                <AppearanceScope
                  appearance={appearance}
                  className="lab-page @container/lab bg-card"
                  data-pattern={navigation.pattern?.id}
                >
                  {navigation.branch === "foundations" && <PageTitle title={pages[page].label} />}
                  {content()}
                </AppearanceScope>
              </main>
              {editing && wide && (
                <AppearanceScope
                  id="lab-editor"
                  appearance={appearance}
                  className="lab-editor"
                  role="region"
                  aria-label="试调样式"
                >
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
