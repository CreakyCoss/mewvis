import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

const widths = { readable: "max-w-3xl", standard: "max-w-6xl", full: "max-w-none" };

export type ContainerProps = ComponentProps<"div"> & {
  width?: keyof typeof widths;
  inset?: boolean;
};

export function Container({ width = "standard", inset = true, className, ...props }: ContainerProps) {
  return (
    <div
      data-slot="container"
      className={cn("mx-auto w-full min-w-0", widths[width], inset && "px-inset", className)}
      {...props}
    />
  );
}
