import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "Git 版本管理",
  category: "extension",
  defaultEnabled: true,
  permissions: ["workspace-files", "process"],
  contributes: {
    schemaVersion: 2,
    apiVersion: 1,
    id: "mewvis.git",
    modules: {
      ui: {
        native: true,
        workspace: { actions: true, fileDecorations: true },
        contributions: [
          {
            id: "version",
            slot: "session.sidebar",
            type: "sidebar",
            title: "版本",
            icon: "git-branch",
            view: { id: "version" },
          },
        ],
      },
    },
  },
});
