import { ExecutionContext, type UIExecutionSource } from "./execution-context";
export type {
  UIExecutionSource,
  UIExecutionSnapshot,
} from "./execution-context";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ExtensionSlotProvider } from "../slots/index";
import {
  bindUIContributions,
  type NativeSidebarBinding,
} from "./contributions";
import { ViewTransportContext } from "../views/transport-context";
import { DecorationContext, type DecorationProvider } from "./file-decorations";
export { useWorkspaceFileDecorations } from "./file-decorations";
import { DialogRuntimeProvider } from "./dialog-context";
import { observeUICatalog } from "./catalog";
import type {
  ExtensionUICatalogSource,
  ExtensionUICatalogState,
} from "../protocol/catalog";
import type { ExtensionViewTransport } from "../protocol/transport";

export type { NativeSidebarBinding } from "./contributions";
export type { ExtensionUICatalogSource } from "../protocol/catalog";

/** Own discovery and view composition; applications bind ports and pages provide layout. */
export function PluginUIProvider({
  source,
  transport,
  execution,
  nativeSidebars,
  children,
}: {
  source: ExtensionUICatalogSource;
  transport: ExtensionViewTransport;
  execution?: UIExecutionSource;
  nativeSidebars?: readonly NativeSidebarBinding[];
  children: ReactNode;
}) {
  const [catalog, setCatalog] = useState<ExtensionUICatalogState>({
    contributions: [],
    error: "",
  });
  useEffect(() => {
    setCatalog({ contributions: [], error: "" });
    const observer = observeUICatalog(source, setCatalog);
    const refresh = () => void observer.refresh();
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      observer.dispose();
    };
  }, [source]);
  const bound = useMemo(
    () => bindUIContributions(catalog.contributions, nativeSidebars),
    [catalog.contributions, nativeSidebars],
  );
  const decorations = useMemo(() => {
    const providers = new Map<string, DecorationProvider>();
    for (const item of bound) {
      if (item.extensionId && item.fileDecorations)
        providers.set(item.extensionId, item.fileDecorations);
    }
    return providers;
  }, [bound]);
  return (
    <ExecutionContext.Provider value={execution}>
      <ViewTransportContext.Provider value={transport}>
        <DialogRuntimeProvider contributions={catalog.contributions}>
          <ExtensionSlotProvider contributions={bound} error={catalog.error}>
            <DecorationContext.Provider value={decorations}>
              {children}
            </DecorationContext.Provider>
          </ExtensionSlotProvider>
        </DialogRuntimeProvider>
      </ViewTransportContext.Provider>
    </ExecutionContext.Provider>
  );
}
