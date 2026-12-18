import type { ConfigurationSchema } from "@mewvis/knowledge-sdk";
import { defineProvider } from "../definition.js";
import { parseBuiltin, type BuiltinConfig } from "./configuration.js";

const configSchema: ConfigurationSchema = {
  type: "object",
  additionalProperties: false,
  required: ["directory"],
  properties: {
    directory: { type: "string", title: "数据目录", minLength: 1 },
    chunkSize: {
      type: "integer",
      title: "分块大小",
      minimum: 1,
      maximum: 16384,
    },
    chunkOverlap: {
      type: "integer",
      title: "分块重叠长度",
      minimum: 0,
      maximum: 16383,
    },
    files: { type: "boolean", title: "启用原件与文件解析", default: true },
  },
};
export default defineProvider({
  id: "builtin",
  name: "内置知识库",
  supportsDemo: true,
  configSchema,
  parseDeployment: (config, directory) =>
    parseBuiltin(configSchema, config, directory),
  credentialReference: (config) =>
    (config as BuiltinConfig).embedding?.credentialRef,
  async create(config, context) {
    const { open } = await import("./service.js");
    return open(config as BuiltinConfig, context);
  },
});
