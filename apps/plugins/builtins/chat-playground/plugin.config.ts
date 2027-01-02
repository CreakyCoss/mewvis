import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "调试台",
  defaultEnabled: true,
  permissions: [
    "chat",
    "workspace-files",
    "chat-knowledge",
    "application-workspaces",
    "application-data",
    "embedded-views",
    "open-external",
  ],
  agentAccess: {
    filesystem: { read: "all", write: "all" },
    network: { hosts: "all" },
    process: { execute: true },
  },
  tools: "./plugin/tools.ts",
  skills: "./plugin/skills.ts",
  app: {
    icon: "./assets/icon.svg",
    cover: "./assets/cover.svg",
    title: "调试台",
  },
});
