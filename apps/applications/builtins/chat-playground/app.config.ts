import { defineConfig } from "@mewvis/app-dev";

export default defineConfig({
  displayName: "调试台",
  icon: "./assets/icon.svg",
  cover: "./assets/cover.svg",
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
  host: {
    tools: "./main/host/tools.ts",
    skills: "./main/host/skills.ts",
  },
  ui: { title: "调试台" },
});
