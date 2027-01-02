import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "智能判断",
  category: "extension",
  defaultEnabled: true,
  permissions: [],
  contributes: {
    schemaVersion: 2,
    apiVersion: 1,
    id: "mewvis.decisions",
    configuration: {
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["rules"],
        properties: {
          rules: {
            type: "array",
            maxItems: 32,
            items: {
              type: "object",
              additionalProperties: false,
              required: [
                "id",
                "name",
                "enabled",
                "priority",
                "when",
                "instructions",
                "threshold",
              ],
              properties: {
                id: {
                  type: "string",
                  pattern: "^[a-z][a-z0-9_]{0,24}$",
                },
                name: {
                  type: "string",
                  minLength: 1,
                  maxLength: 64,
                },
                enabled: {
                  type: "boolean",
                },
                priority: {
                  type: "integer",
                  minimum: 0,
                  maximum: 100,
                },
                when: {
                  type: "string",
                  minLength: 1,
                  maxLength: 1000,
                },
                instructions: {
                  type: "string",
                  minLength: 1,
                  maxLength: 8000,
                },
                threshold: {
                  type: "number",
                  minimum: 0,
                  maximum: 1,
                },
              },
            },
          },
        },
      },
      defaults: {
        rules: [],
      },
    },
    host: {
      optional: ["configuration.read", "configuration.write", "tasks.run"],
      provides: ["decisions.evaluate"],
    },
    modules: {
      agent: {
        entry: "./agent.js",
        capabilities: ["commands", "tools"],
      },
      ui: {
        entry: "./ui.js",
        contributions: [
          {
            id: "settings",
            slot: "plugin.settings",
            type: "settings",
            title: "智能判断",
            view: {
              id: "settings",
            },
          },
          {
            id: "rule-editor",
            slot: "plugin.dialog",
            type: "dialog",
            title: "编辑判断规则",
            size: "lg",
            view: {
              id: "rule-editor",
            },
          },
        ],
      },
    },
  },
});
