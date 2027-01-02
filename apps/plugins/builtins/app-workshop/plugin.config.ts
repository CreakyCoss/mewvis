import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "应用工坊",
  defaultEnabled: true,
  permissions: [
    "application-workspaces",
    "application-data",
    "workspace-files",
    "chat",
    "embedded-views",
  ],
  agentAccess: {
    filesystem: {
      read: [{ base: "workspace" }],
      write: [{ base: "workspace" }],
    },
    network: { hosts: [] },
    process: { execute: false },
  },
  entry: "./plugin/index.ts",
  app: {
    icon: "./assets/icon.svg",
    cover: "./assets/cover.svg",
    title: "应用工坊",
  },
});
