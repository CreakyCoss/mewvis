import { defineConfig } from "@mewvis/app-dev";

export default defineConfig({
  displayName: "设计系统",
  icon: "./assets/icon.svg",
  defaultEnabled: true,
  permissions: [],
  ui: { title: "设计系统", layout: "fullscreen", immersive: true },
});
