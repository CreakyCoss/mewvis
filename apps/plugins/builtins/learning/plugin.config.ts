import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "学习工坊",
  defaultEnabled: true,
  permissions: ["chat", "application-workspaces", "application-data"],
  agentAccess: { process: { execute: false } },
  app: {
    icon: "./assets/icon.svg",
    cover: "./assets/cover.svg",
    title: "学习工坊",
  },
});
