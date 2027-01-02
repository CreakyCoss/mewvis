import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "口袋文明",
  defaultEnabled: true,
  permissions: ["application-data", "application-workspaces", "chat"],
  agentAccess: {
    filesystem: { read: [], write: [] },
    network: { hosts: [] },
    process: { execute: false },
  },
  app: {
    icon: "./assets/icon.svg",
    cover: "./assets/cover.svg",
    title: "口袋文明",
    layout: "fullscreen",
    immersive: true,
  },
});
