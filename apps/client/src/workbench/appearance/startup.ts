import { resolveAppearance } from "design-system/lib/appearance";
import { darkMediaQuery, readAppearance, startupColors } from "./preferences";

// This small entry is bundled into the HTML head, before CSS and React load.
const root = document.documentElement;
const requested = new URLSearchParams(location.search).get("startup-theme");
const system = window.matchMedia?.(darkMediaQuery).matches ? "dark" : "light";
const saved = readAppearance();
const { mode, tokens } = resolveAppearance(
  requested === "dark" || requested === "light" ? { ...saved, scheme: requested } : saved,
  system,
);
root.dataset.startupTheme = mode;
root.dataset.theme = mode;
root.classList.toggle("dark", mode === "dark");
for (const [slot, token] of startupColors) {
  if (tokens[token]) root.style.setProperty("--startup-" + slot, tokens[token]);
}
