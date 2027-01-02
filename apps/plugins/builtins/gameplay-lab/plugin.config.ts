import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "游戏沙盘",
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
  app: {
    icon: "./assets/icon.svg",
    cover: "./assets/cover.svg",

    entry: "./main/app/App.tsx",
    title: "游戏沙盘",
    layout: "fullscreen",
    immersive: true,
  },
});
