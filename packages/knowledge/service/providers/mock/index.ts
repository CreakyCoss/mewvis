import { defineProvider } from "../definition.js";

export default defineProvider({
  id: "mock",
  name: "只读示例",
  allowBrowserConnections: true,
  configSchema: { type: "object", additionalProperties: false, properties: {} },
  async create() {
    const { open } = await import("./service.js");
    return open();
  },
});
