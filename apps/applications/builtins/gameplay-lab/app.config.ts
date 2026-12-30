import { defineConfig } from "@mewvis/app-dev";

export default defineConfig({
  displayName: "游戏沙盘",
  icon: "./assets/icon.svg",
  cover: "./assets/cover.svg",
  defaultEnabled: true,
  permissions: [
    "application-data",
    "application-workspaces",
    "workspace-files",
  ],
  agentAccess: {
    filesystem: { read: [], write: [] },
    network: { hosts: [] },
    process: { execute: false },
  },
  ui: {
    entry: "./main/app/App.tsx",
    title: "游戏沙盘",
    layout: "fullscreen",
    immersive: true,
  },
});
