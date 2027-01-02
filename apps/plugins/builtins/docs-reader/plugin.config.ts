import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "文档中心",
  defaultEnabled: true,
  permissions: ["open-external"],
  tools: "./plugin/tools.ts",
  app: {
    icon: "./assets/icon.svg",
    cover: "./assets/cover.svg",
    title: "文档中心",
  },
});
