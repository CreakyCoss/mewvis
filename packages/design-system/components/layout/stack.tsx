import { Flex, type FlexProps } from "./flex";

/** Rows wrap actions by default. Columns keep related controls together at the current density. */
export function Stack({
  direction = "column",
  gap = direction === "row" ? "sm" : "group",
  align = direction === "row" ? "center" : "stretch",
  wrap = direction === "row",
  ...props
}: FlexProps) {
  return <Flex data-slot="stack" direction={direction} align={align} gap={gap} wrap={wrap} {...props} />;
}
