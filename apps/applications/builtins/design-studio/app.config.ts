import { defineConfig } from "@mewvis/app-dev";

export default defineConfig({
  displayName: "设计画布",
  icon: "./assets/icon.svg",
  cover: "./assets/cover.svg",
  defaultEnabled: true,
  permissions: ["application-workspaces", "workspace-files"],
  ui: { title: "设计画布", layout: "fullscreen" },
});
