import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "设计画布",
  defaultEnabled: true,
  permissions: ["application-workspaces", "workspace-files"],
  app: {
    icon: "./assets/icon.svg",
    cover: "./assets/cover.svg",
    title: "设计画布",
    layout: "fullscreen",
  },
});
