import { useLayoutEffect, useState } from "react";
import type { ResolvedAppearance } from "design-system/lib/appearance";
import { colors, lengths, typography, type ColorName } from "./catalog";
import type { resolvePreview } from "./appearance";

type Length = (typeof lengths)[number];
type TextRole = (typeof typography)[number][0];
export interface Samples {
  color: Record<ColorName, string>;
  px: Record<Length, number>;
  text: Record<TextRole, { size: number; leading: number }>;
  motion: { fast: string; base: string; easing: string };
}
export type Pair = { light: Samples; dark: Samples };

const colorKeys = Object.values(colors)
  .flat()
  .map(([name]) => name);
const px = (s: string) => Math.round(parseFloat(s) * 100) / 100;

// Minification can serialize the same token as ".12s" or "120ms".
function duration(value: string) {
  const milliseconds = value.endsWith("ms") ? parseFloat(value) : parseFloat(value) * 1000;
  return `${Math.round(milliseconds)} ms`;
}

// Resolve calc(), round() and color-mix() with the same CSS engine that paints
// the examples. Batch writes first, then read once per palette change.
function measure(appearance: ResolvedAppearance): Samples {
  const scope = document.createElement("div");
  scope.hidden = true;
  scope.dataset.appearanceScope = appearance.mode;
  for (const [name, value] of Object.entries(appearance.tokens)) scope.style.setProperty(name, value);
  function probe(styles: Partial<CSSStyleDeclaration>) {
    const item = document.createElement("div");
    Object.assign(item.style, styles);
    scope.append(item);
    return item;
  }
  const swatches = colorKeys.map((name) => [name, probe({ color: `var(--${name})` })] as const);
  const measures = lengths.map((name) => [name, probe({ height: `var(--${name})` })] as const);
  const text = typography.map(
    ([name]) =>
      [
        name,
        probe({
          fontSize: `var(--${name}-size)`,
          lineHeight: `var(--${name}-leading)`,
        }),
      ] as const,
  );
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const hex = (color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const rgba = ctx.getImageData(0, 0, 1, 1).data;
    return (
      "#" +
      Array.from(rgba.subarray(0, 3), (value) => value.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase()
    );
  };
  document.body.append(scope);
  try {
    const style = getComputedStyle(scope);
    const property = (name: string) => style.getPropertyValue(name).trim();
    return {
      color: Object.fromEntries(
        swatches.map(([name, element]) => [name, hex(getComputedStyle(element).color)]),
      ) as Samples["color"],
      px: Object.fromEntries(
        measures.map(([name, element]) => [name, px(getComputedStyle(element).height)]),
      ) as Samples["px"],
      text: Object.fromEntries(
        text.map(([name, element]) => {
          const font = getComputedStyle(element);
          return [name, { size: px(font.fontSize), leading: px(font.lineHeight) }];
        }),
      ) as Samples["text"],
      motion: {
        fast: duration(property("--motion-fast")),
        base: duration(property("--motion-base")),
        easing: property("--ease-standard"),
      },
    };
  } finally {
    scope.remove();
  }
}

export function useSamples(preview: ReturnType<typeof resolvePreview>) {
  const [samples, setSamples] = useState<Pair>();
  useLayoutEffect(() => {
    setSamples({ light: measure(preview.light), dark: measure(preview.dark) });
  }, [preview]);
  return samples;
}
