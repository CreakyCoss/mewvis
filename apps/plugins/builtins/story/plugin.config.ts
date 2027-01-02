import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "故事工坊",
  defaultEnabled: true,
  permissions: [
    "application-workspaces",
    "application-data",
    "chat",
    "chat-knowledge",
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
    title: "故事工坊",
  },
});
