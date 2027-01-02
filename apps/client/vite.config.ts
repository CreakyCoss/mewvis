import { defineConfig, type UserConfig } from "vite";
import { nativePluginUI } from "./scripts/app/native-plugins.mjs";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { buildSync } from "esbuild";
import path from "path";
import { fileURLToPath } from "node:url";

export const clientRoot = fileURLToPath(new URL("./", import.meta.url));

export function createClientConfig(platformModule: string, outDir: string): UserConfig {
  return {
    root: clientRoot,
    plugins: [
      nativePluginUI(),
      react(),
      tailwindcss(),
      {
        name: "startup-appearance",
        transformIndexHtml(html) {
          const marker = "<!-- startup-appearance -->";
          if (!html.includes(marker)) return html;
          // The splash is visible before the application's module graph loads.
          // Use the shared reader and resolver here too, in Web and Desktop.
          const script = buildSync({
            entryPoints: [path.resolve(clientRoot, "src/workbench/appearance/startup.ts")],
            bundle: true,
            write: false,
            format: "iife",
            target: "es2020",
            minify: true,
          }).outputFiles[0].text;
          return html.replace(marker, () => `<script>${script}</script>`);
        },
      },
    ],
    resolve: {
      alias: {
        "@": path.resolve(clientRoot, "src"),
        "@platform-impl": platformModule,
        "@agent-runtime": path.resolve(clientRoot, "../agent-runtime/src"),
        "@engines": path.resolve(clientRoot, "../agent-runtime/src/engines"),
      },
    },

    build: { outDir, emptyOutDir: true },
    server: {
      port: 1420,
      strictPort: true,
    },
  };
}

export default defineConfig(
  createClientConfig(path.resolve(clientRoot, "src/platform/web.ts"), path.resolve(clientRoot, "dist")),
);
