import type { ConfigurationSchema } from "@mewvis/knowledge-sdk";
import type { BuiltinOptions } from "./options.js";
import { defineProvider } from "../definition.js";
import { parseBuiltin, type BuiltinConfig } from "./configuration.js";

const limit = (title: string, maximum = Number.MAX_SAFE_INTEGER) =>
  ({ type: "integer", title, minimum: 1, maximum }) as const;

const configSchema: ConfigurationSchema = {
  type: "object",
  additionalProperties: false,
  required: ["directory"],
  properties: {
    directory: {
      type: "string",
      title: "数据目录",
      format: "directory",
      description:
        "选择服务所在电脑上可读写的专用目录。此处保存数据库和原件，不会自动导入已有文件。",
      minLength: 1,
    },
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
    limits: {
      type: "object",
      title: "导入和检索限制",
      additionalProperties: false,
      properties: {
        maxImportDocuments: limit("单批文档数", 1000),
        maxDocumentCharacters: limit("单篇文档字符数", 16_000_000),
        maxChunksPerBase: limit("单库分块数"),
        maxVectorSearchChunks: limit("向量检索分块数"),
        maxVectorSearchBytes: limit("向量检索字节数"),
      },
    },
    attachments: {
      type: "object",
      title: "附件限制",
      additionalProperties: false,
      properties: {
        maxBytes: limit("单个附件字节数", 128 * 1024 * 1024),
        uploadExpiryMs: limit("上传会话有效期（毫秒）"),
        unreferencedRetentionMs: limit("未引用原件保留时间（毫秒）"),
      },
    },
  },
};
/** 每个注册项独立持有解析器和模型，其他 Provider 无法访问。 */
export function createBuiltinProvider(options: BuiltinOptions = {}) {
  return defineProvider({
    id: "builtin",
    name: "内置知识库",
    allowBrowserConnections: true,
    async checkLocalConfig({ directory }) {
      const { checkDirectory } = await import("./directory.js");
      await checkDirectory(directory);
    },
    async countLocalBases({ directory }) {
      const { countBases } = await import("./sqlite/store.js");
      return countBases(directory as string);
    },
    fromDataDirectory: (directory) => ({ directory }),
    supportsDemo: true,
    configSchema,
    parseDeployment: (config, directory) =>
      parseBuiltin(configSchema, config, directory),
    credentialReference: (config) =>
      (config as BuiltinConfig).embedding?.credentialRef,
    async create(config, context) {
      const { open } = await import("./service.js");
      return open(config as BuiltinConfig, context, options);
    },
  });
}

export default createBuiltinProvider();
