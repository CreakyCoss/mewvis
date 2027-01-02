import type { DecorationProvider } from "./file-decorations";
import type { ComponentType } from "react";
import type { UISessionContext } from "../index.js";
import type { ExtensionUIContribution } from "../protocol/transport";
import type { UIHostContribution } from "../slots/index";
import { ExtensionView } from "../views/frame-view";

/** Supplied by the workbench build. A manifest can never specify an import path. */
export interface NativeSidebarBinding {
  packageId: string;
  localId: string;
  key: string;
  order: number;
  View: ComponentType<UISessionContext>;
  fileDecorations?: DecorationProvider;
}

type BoundContribution = UIHostContribution & {
  fileDecorations?: DecorationProvider;
};

/** Bind the source once. Placement and presentation belong entirely to the page. */
export function bindUIContributions(
  contributions: readonly ExtensionUIContribution[],
  nativeSidebars: readonly NativeSidebarBinding[] = [],
): BoundContribution[] {
  const bound: UIHostContribution[] = [];
  // Preserve the catalog order and namespaced keys of sandbox views.
  const native: (BoundContribution & { order: number })[] = [];
  for (const item of contributions) {
    if (item.nativePackageId !== undefined) {
      if (item.type !== "sidebar") continue;
      const binding = nativeSidebars.find(
        ({ packageId, localId }) =>
          packageId === item.nativePackageId &&
          localId === item.id &&
          item.view.id === localId,
      );
      if (!binding) continue;
      const { View, key, order } = binding;
      native.push({
        key,
        order,
        extensionId: item.extensionId,
        revision: item.revision,
        contribution: item,
        ...(item.fileDecorations && {
          fileDecorations: binding.fileDecorations,
        }),
        renderView: (_, context) => {
          if (
            context.workspacePath === undefined ||
            context.chatId === undefined
          )
            return null;
          return (
            <View
              workspacePath={context.workspacePath}
              chatId={context.chatId}
            />
          );
        },
      });
      continue;
    }
    const key = `plugin:${item.extensionId}/${item.id}`;
    const title = "title" in item ? item.title : item.id;
    if (!("view" in item)) {
      bound.push({
        key,
        contribution: item,
        extensionId: item.extensionId,
        revision: item.revision,
      } as UIHostContribution);
      continue;
    }
    bound.push({
      key,
      extensionId: item.extensionId,
      revision: item.revision,
      contribution: item,
      renderView: (view, context) => (
        <ExtensionView
          extensionId={item.extensionId}
          contributionId={item.id}
          viewId={view.id}
          revision={item.revision}
          title={title}
          {...context}
        />
      ),
    } as UIHostContribution);
  }
  native.sort((a, b) => a.order - b.order || a.key.localeCompare(b.key));
  return [...native, ...bound];
}
