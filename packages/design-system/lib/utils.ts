import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Match theme.css so e.g. text-primary doesn't displace the text-label size.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["title", "body", "label", "caption"],
      radius: ["tag", "control", "panel"],
      spacing: ["control", "group", "inset", "icon-sm", "icon", "icon-lg", "icon-xl"],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
