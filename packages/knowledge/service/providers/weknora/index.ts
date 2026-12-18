import { defineProvider } from "../definition.js";

export default defineProvider({
  id: "weknora",
  allowBrowserConnections: true,
  name: "WeKnora",
  configSchema: {
    type: "object",
    additionalProperties: false,
    required: ["endpoint", "apiKey", "baseId"],
    properties: {
      endpoint: {
        type: "string",
        format: "uri",
        title: "服务地址（含 /api/v1）",
      },
      apiKey: {
        type: "string",
        minLength: 1,
        title: "API Key",
        writeOnly: true,
      },
      baseId: { type: "string", minLength: 1, title: "知识库 ID" },
      allowImport: {
        type: "boolean",
        default: false,
        title: "允许文件导入（需要写入权限）",
      },
    },
  },
  credentialField: "apiKey",
  async create(config, context) {
    const { open } = await import("./service.js");
    return open(config, context);
  },
});
