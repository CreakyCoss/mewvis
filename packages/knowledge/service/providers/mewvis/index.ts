import { defineProvider } from "../definition.js";

export default defineProvider({
  id: "mewvis",
  name: "标准知识库服务",
  configSchema: {
    type: "object",
    additionalProperties: false,
    required: ["endpoint"],
    properties: {
      endpoint: { type: "string", title: "服务地址", format: "uri" },
      token: {
        type: "string",
        title: "访问令牌",
        writeOnly: true,
        minLength: 1,
      },
    },
  },
  allowBrowserConnections: true,
  allowTransferOrigins: true,
  forwardsRequests: true,
  credentialField: "token",
  async create({ endpoint }, context) {
    const { open } = await import("./service.js");
    return open(endpoint as string, context);
  },
});
