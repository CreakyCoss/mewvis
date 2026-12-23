import { defineProvider } from "../definition.js";

export default defineProvider({
  id: "http-search",
  allowBrowserConnections: true,
  name: "HTTP 检索",
  configSchema: {
    type: "object",
    additionalProperties: false,
    required: ["endpoint", "serviceId", "baseId", "baseName"],
    properties: {
      endpoint: { type: "string", format: "uri", title: "检索地址" },
      apiKey: {
        type: "string",
        writeOnly: true,
        title: "访问令牌",
        minLength: 1,
      },
      serviceId: { type: "string", title: "服务 ID", minLength: 1 },
      baseId: { type: "string", title: "知识库 ID", minLength: 1 },
      baseName: { type: "string", title: "知识库名称", minLength: 1 },
      maxResults: {
        type: "integer",
        minimum: 1,
        maximum: 100,
        default: 5,
        title: "最多返回条数",
      },
      timeoutMs: {
        type: "integer",
        minimum: 1,
        maximum: 2147483647,
        default: 30_000,
        title: "超时（毫秒）",
      },
      fields: {
        type: "object",
        title: "字段映射",
        additionalProperties: false,
        properties: {
          query: { type: "string", title: "查询字段" },
          limit: { type: "string", title: "限制字段" },
          hits: { type: "string", title: "结果列表" },
          title: { type: "string", title: "标题字段" },
          text: { type: "string", title: "正文字段" },
        },
      },
    },
  },
  credentialField: "apiKey",
  async create(config, context) {
    const { open } = await import("./service.js");
    return open(config, context);
  },
});
