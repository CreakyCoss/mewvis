import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "RSS 阅读器",
  defaultEnabled: true,
  permissions: ["network", "application-data", "open-external"],
  entry: "./plugin/index.ts",
  services: "./plugin/services.ts",
  references: "./plugin/references.ts",
  app: {
    icon: "./assets/icon.svg",
    cover: "./assets/cover.svg",
    title: "RSS 阅读器",
  },
});
