import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "设计系统",
  defaultEnabled: true,
  permissions: ["appearance.read"],
  app: {
    icon: "./assets/icon.svg",
    cover: "./assets/cover.svg",
    title: "设计系统",
    layout: "fullscreen",
    immersive: true,
  },
});
