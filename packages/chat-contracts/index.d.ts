import type {
  AgentPermissions,
  AgentPermissionOption,
} from "./agent-permissions.js";
import type { RuntimeModelThinking } from "./model-thinking.js";
import type {
  RuntimeModelCapabilities,
  RuntimeModelLimits,
  RuntimeModelModality,
} from "./model-capabilities.js";

/** Only metadata explicitly reported by the discovery endpoint; omitted fields are unknown. */
export interface DiscoveredProviderModel {
  modelId: string;
  modelName: string;
  capabilities?: Partial<RuntimeModelCapabilities>;
  limits?: RuntimeModelLimits;
  /** API values only; the editor supplies labels and does not select a default effort. */
  thinking?: { levels: string[] };
}

/** Risk levels ordered from least to most severe. */
export declare const RISK_LEVELS: readonly ["low", "medium", "high"];
export type RiskLevel = (typeof RISK_LEVELS)[number];
export declare function isRiskLevel(value: unknown): value is RiskLevel;

export type {
  AgentAccess,
  AgentAccessBase,
  AgentAccessPath,
  AgentAccessPaths,
} from "./agent-access.js";
export type { RuntimeModelThinking } from "./model-thinking.js";
export type {
  ModelConfiguration,
  ModelConnection,
  ModelPurpose,
  ModelParameter,
  ModelSchemaOption,
  ModelRequest,
  ModelResponse,
  ModelOutputRule,
  ModelProtocol,
  JsonValue,
  JsonSchema,
} from "./model-configuration.js";
export type {
  RuntimeModelCapabilities,
  RuntimeModelLimits,
  RuntimeModelModality,
  RuntimeModelOperation,
} from "./model-capabilities.js";
export type {
  AgentPermissions,
  AgentPermissionOption,
} from "./agent-permissions.js";

export type ChatQuestionInput = {
  type: "text" | "select";
  label?: string;
  options?: { value: string; label: string; description?: string }[];
  selected?: string;
};

export type ChatToolEvent = {
  id: string;
  kind: "input" | "update" | "output";
  content: string;
  isError?: boolean;
};

/** Saved file metadata only. Temporary preview URLs are created by each view. */
export type ChatMediaArtifact = {
  type: "image" | "video" | "audio";
  filePath: string;
  /** Actual saved basename. Optional for older tool results and saved history. */
  fileName?: string;
  mimeType?: string;
  size?: number;
};
export type ChatMediaResult = {
  status: "running" | "completed" | "failed" | "stopped" | "needs_input";
  purpose?:
    "image-generation" | "image-editing" | "video-generation" | "speech";
  message?: string;
  error?: string;
  outputs: ChatMediaArtifact[];
};

/** Configured media purposes supported by the runtime, before application tool grants. No connection or request data. */
export type ModelMediaPurpose = {
  type: NonNullable<ChatMediaResult["purpose"]>;
  input: RuntimeModelModality[];
  output: RuntimeModelModality[];
};

export type ChatAssistantMessageBlock =
  | {
      id: string;
      type: "thinking";
      content: string;
    }
  | {
      id: string;
      type: "text";
      content: string;
    }
  | {
      id: string;
      type: "tool";
      toolCallId: string;
      name: string;
      events: ChatToolEvent[];
      status: "running" | "done" | "error";
      media?: ChatMediaResult;
    };

export type ChatUserMessageBlock =
  | {
      id: string;
      type: "text";
      content: string;
    }
  | {
      id: string;
      type: "file-reference";
      path: string;
    }
  | {
      id: string;
      type: "command-reference";
      commandId: string;
      name: string;
    }
  | {
      id: string;
      type: "plugin-reference";
      target: PluginReferenceTarget;
      name: string;
    }
  | {
      id: string;
      type: "agent-reference";
      agentId: string;
      name: string;
    }
  | {
      id: string;
      type: "skill-reference";
      skillKey: string;
      name: string;
    };

type ChatMessageBase = {
  id: string;
  createdAt: number;
  status?: "loading" | "streaming" | "done" | "error";
};

export type ChatUserMessage = ChatMessageBase & {
  role: "user";
  blocks: ChatUserMessageBlock[];
};

/** Evidence captured for this turn. No provider configuration or source URLs. */
export type KnowledgeCitation = {
  target: string;
  library: string;
  title: string;
  text: string;
  location?: string;
  document?: {
    id: string;
    revision: string;
    /** Saved excerpt and optional highlight, both absolute Unicode code-point ranges. */
    start: number;
    end: number;
    focus?: { start: number; end: number };
  };
};
export type ChatKnowledge = {
  citations: KnowledgeCitation[];
  notice?: string;
};

export type ChatAssistantMessage = ChatMessageBase & {
  role: "assistant";
  blocks: ChatAssistantMessageBlock[];
  knowledge?: ChatKnowledge;
  /** Built-in avatar ID or a plugin-owned image URL/data URI. */
  agentAvatar?: string;
  /** Message whose execution produced this subtask output. */
  parentMessageId?: string;
  agentName?: string;
};

export type ChatMessage = ChatUserMessage | ChatAssistantMessage;

export type ChatPendingQuestion = {
  taskId: string;
  questionId: string;
  question: string;
  expiresAt: number;
  context?: string | null;
  input?: ChatQuestionInput;
};

export type SessionIdentity = { scope: string; id: string };

export type ChatPermissionMode = AgentPermissions["mode"];
export type ChatPendingApproval = {
  taskId: string;
  approvalId: string;
  executionId: string;
  summary: string;
  details: string;
  reason: string;
  expiresAt: number;
};
export type ChatKnowledgeDocument = {
  id: string;
  title: string;
  state: "pending" | "indexing" | "ready" | "failed";
};
export type ChatRunConfig = {
  selectedModelId: string;
  thinkingLevel?: string | null;
  selectedAgentId: string;
  selectedSkillKeys: string[];
  selectedKnowledgeCollectionIds: string[];
  /** Only partial selections are recorded. An absent entry means the entire selected collection. */
  knowledgeDocumentIds?: Record<string, string[]>;
  permissionMode: ChatPermissionMode | null;
};
export type ResourceOption = {
  value: string;
  label: string;
  description: string;
  isDefault: boolean;
};
export type SkillOption = {
  key: string;
  name: string;
  label: string;
  description: string;
};
export type PluginReferenceTarget = {
  pluginId: string;
  referenceId: string;
  resourceIds: string[];
};
export type PluginReferenceOption = Omit<
  PluginReferenceTarget,
  "resourceIds"
> & {
  pluginName: string;
  label: string;
  description?: string;
  keywords?: string[];
  icon?: "app" | "rss" | "book" | "folder" | "database";
  levels: string[];
};
export type SearchPluginReferences = (
  target: PluginReferenceTarget,
  query: string,
) => Promise<{ id: string; label: string }[]>;
export type ChatResources = {
  commands?: {
    id: string;
    label?: string;
    description: string;
    pluginName?: string;
  }[];
  permissionOptions?: AgentPermissionOption[];
  models?: (ResourceOption & {
    selectedLabel: string;
    thinking?: RuntimeModelThinking;
    capabilities?: RuntimeModelCapabilities;
    mediaPurposes?: ModelMediaPurpose[];
  })[];
  agents?: (ResourceOption & {
    category?: string;
  })[];
  references?: PluginReferenceOption[];
  skillGroups?: (ResourceOption & { skills: SkillOption[] })[];
  tools?: ResourceOption[];
  knowledgeCollections?: (ResourceOption & {
    connectionKey?: string;
    connectionName?: string;
    providerId?: string;
    providerName?: string;
    documentCount?: number;
    documentSelection?: boolean;
  })[];
  knowledgeNotice?: string;
  errors?: Partial<
    Record<
      | "models"
      | "agents"
      | "references"
      | "skillGroups"
      | "tools"
      | "knowledgeCollections"
      | "commands",
      string
    >
  >;
};
type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never;
export type MessagePart = WithoutId<ChatUserMessageBlock>;
export type MessageInput = {
  text: string;
  blocks?: MessagePart[];
  requestId?: string;
};
export type ChatContext = {
  systemPrompt?: string;
  requestContext?: string;
  runtimeInstruction?: string;
};
export type ChatRecord = {
  title: string;
  messages: ChatMessage[];
  config?: Partial<ChatRunConfig>;
};
export type ChatPhase =
  | "initializing"
  | "idle"
  | "preparing"
  | "submitting"
  | "running"
  | "pausing"
  | "paused"
  | "waiting"
  | "stopping"
  | "closing"
  | "closed";
export type ChatExecution = {
  taskId: string;
  /** A failed cancellation can be retried while the task remains reserved. */
  cancelError?: string;
  state:
    | "running"
    | "pausing"
    | "paused"
    | "cancelling"
    | "completed"
    | "cancelled"
    | "failed";
};
export type ChatSnapshot = {
  /** Host execution state shared by all views; retained at completion for activity correlation. */
  execution?: ChatExecution;
  identity: SessionIdentity;
  phase: ChatPhase;
  initialized: boolean;
  title: string;
  messages: ChatMessage[];
  config: ChatRunConfig;
  resources: ChatResources;
  activeTaskId: string | null;
  pendingQuestion: ChatPendingQuestion | null;
  /** Host-owned approval; applications may observe but cannot approve it. */
  pendingApproval: ChatPendingApproval | null;
  answering: boolean;
  error: string;
  initializationError: string;
  saveError: string;
  dirty: boolean;
};
export type SendResult = {
  status: "dispatched" | "cancelled" | "rejected";
  taskId?: string;
  reason?: string;
};
export type OperationResult = { ok: true } | { ok: false; error: string };
export interface ChatSession {
  readonly identity: SessionIdentity;
  getSnapshot(): Readonly<ChatSnapshot>;
  subscribe(listener: () => void): () => void;
  send(input: MessageInput): Promise<SendResult>;
  stop(): Promise<OperationResult>;
  resume?(): Promise<OperationResult>;
  answer(input: {
    questionId: string;
    /** null cancels this question without stopping the task. */
    answer: string | null;
  }): Promise<OperationResult>;
  updateConfig(patch: Partial<ChatRunConfig>): Promise<OperationResult>;
  listKnowledgeDocuments?(
    collectionId: string,
  ): Promise<ChatKnowledgeDocument[]>;
  refreshResources(options?: { background?: boolean }): Promise<void>;
  retryInitialization(): Promise<void>;
  flush(): Promise<OperationResult>;
  retrySave(): Promise<OperationResult>;
  close(): Promise<OperationResult>;
}
