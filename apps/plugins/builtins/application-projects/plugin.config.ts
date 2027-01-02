import { defineConfig } from "@mewvis/plugin-dev";

export default defineConfig({
  displayName: "应用项目",
  defaultEnabled: true,
  permissions: ["application-workspaces", "application-data", "chat"],
  agentAccess: {
    filesystem: {
      read: [{ base: "workspace" }],
      write: [{ base: "workspace" }],
    },
    network: { hosts: [] },
    process: { execute: false },
  },
  entry: "./plugin/index.ts",
  projectBuilds: {
    read: "app_project_read_build",
    package: "app_project_package",
  },
  category: "service",
});
