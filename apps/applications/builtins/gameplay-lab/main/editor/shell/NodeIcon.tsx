import { Box } from "lucide-react";
import type { ComponentDefinition } from "../core/components/types";
import type { Values } from "../core/scene/model";

export function resolveIcon(
  definition?: ComponentDefinition,
  props: Readonly<Values> = {},
) {
  return definition?.icon?.(props) ?? Box;
}

export function NodeIcon({
  definition,
  props = {},
  size = 16,
}: {
  definition?: ComponentDefinition;
  props?: Readonly<Values>;
  size?: number;
}) {
  const Icon = resolveIcon(definition, props);
  return <Icon size={size} aria-hidden strokeWidth={1.65} />;
}
