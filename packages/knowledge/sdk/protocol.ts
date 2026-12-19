/** 服务端适配器和协议测试使用的底层传输工具。应用从包根入口调用 Knowledge.connect。 */
export {
  createTransportClient,
  type KnowledgeClientOptions,
} from "./internal/client.js";
export {
  createKnowledgeHttpTransport,
  type KnowledgeHttpTransportOptions,
} from "./internal/http.js";
