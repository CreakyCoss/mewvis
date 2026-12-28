"use client";

import { createContext, useContext, useState, type ComponentPropsWithoutRef } from "react";
import type { ResolvedAppearance } from "../lib/appearance";

const AppearanceContainer = createContext<HTMLElement | undefined>(undefined);

/** Undefined outside a local appearance keeps Radix's normal document.body portal. */
export function useAppearanceContainer() {
  return useContext(AppearanceContainer);
}

/** Reset inherited theme aliases and keep portalled controls in the same palette. */
export function AppearanceScope({
  appearance,
  children,
  style,
  ...props
}: ComponentPropsWithoutRef<"div"> & { appearance: ResolvedAppearance }) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  return (
    <div
      {...props}
      ref={setContainer}
      data-appearance-scope={appearance.mode}
      style={{ ...appearance.tokens, ...style }}
    >
      <AppearanceContainer.Provider value={container ?? undefined}>{children}</AppearanceContainer.Provider>
    </div>
  );
}
