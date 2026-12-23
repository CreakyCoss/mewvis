import type { KnowledgeTextDocument } from "@mewvis/knowledge-sdk";
import type { ProviderContext } from "../../index.js";

/** 仅由内置实现的工厂持有，不能通过连接配置传入。 */
export interface BuiltinOptions {
  /** 内置服务使用的文件解析器，恢复未完成任务时也会用到。 */
  readonly fileParser?: KnowledgeFileParser;
  /** 注入向量模型，与启动配置中的 embedding 互斥。 */
  readonly embedding?: KnowledgeEmbeddingProvider;
}

/** 运行时只接收已绑定到当前连接的凭据。 */
export type BuiltinRuntimeOptions = BuiltinOptions &
  Pick<ProviderContext, "fetch" | "credential">;

export interface KnowledgeEmbeddingProvider {
  /** 向量空间的稳定标识，包含模型版本和输入格式，不含凭据。 */
  readonly signature: string;
  readonly dimensions?: number;
  /** 此模型的最低余弦相似度，默认 0.3，调整后无需重建索引。 */
  readonly minSimilarity?: number;
  embed(
    documents: readonly { readonly title: string; readonly text: string }[],
    context: {
      readonly purpose: "document" | "query";
      readonly signal: AbortSignal;
    },
  ): Promise<readonly (readonly number[])[]>;
}

export interface KnowledgeFileParser {
  readonly extensions: readonly string[];
  readonly maxBatchBytes: number;
  previewWarnings?(document: KnowledgeTextDocument): readonly string[];
  parse(
    fileName: string,
    bytes: Uint8Array,
    signal: AbortSignal,
  ): Promise<KnowledgeTextDocument>;
}
