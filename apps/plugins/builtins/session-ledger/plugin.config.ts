import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "会话链路",
  category: "extension",
  defaultEnabled: true,
  permissions: [],
  contributes: {
    schemaVersion: 2,
    id: "mewvis.session-ledger",
    host: {
      required: ["session.ledger.read"],
      optional: ["session.summarize"],
    },
    modules: {
      ui: {
        entry: "./ui.js",
        contributions: [
          {
            id: "ledger",
            slot: "session.dialog",
            type: "dialog",
            title: "运行链路",
            size: "lg",
            view: {
              id: "ledger",
            },
          },
          {
            id: "open-ledger",
            slot: "session.header-actions",
            type: "action",
            title: "运行链路",
            icon: "activity",
            trigger: {
              kind: "dialog",
              id: "ledger",
            },
          },
        ],
      },
    },
    apiVersion: 1,
  },
});
