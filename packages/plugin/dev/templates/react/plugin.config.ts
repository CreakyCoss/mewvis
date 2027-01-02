import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  app: {},
  displayName: "__APPLICATION_NAME__",
  permissions: ["chat", "application-workspaces"],
  agentAccess: {
    filesystem: {
      read: [{ base: "workspace" }],
      write: [{ base: "workspace" }],
    },
  },
    tools: "./plugin/tools.ts",
    skills: "./plugin/skills.ts",
});
