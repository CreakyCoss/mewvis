export const modelTypes = ["对话", "嵌入", "图像", "语音", "重排"];
export const credentials = ["工作区密钥 ···· 2F9A", "个人密钥 ···· 71B6", "无需密钥"];

export type Model = { id: string; type: string };
export type Provider = {
  name: string;
  endpoint: string;
  credential: string;
  enabled: boolean;
  models: Model[];
};

export const providers: Provider[] = [
  {
    name: "OpenAI",
    endpoint: "https://api.openai.com/v1",
    credential: credentials[0]!,
    enabled: true,
    models: [
      { id: "gpt-4.1", type: "对话" },
      { id: "gpt-4o-mini", type: "对话" },
      { id: "text-embedding-3-small", type: "嵌入" },
    ],
  },
  {
    name: "DeepSeek",
    endpoint: "https://api.deepseek.com",
    credential: credentials[1]!,
    enabled: true,
    models: [
      { id: "deepseek-chat", type: "对话" },
      { id: "deepseek-reasoner", type: "对话" },
    ],
  },
  {
    name: "Anthropic",
    endpoint: "https://api.anthropic.com",
    credential: credentials[0]!,
    enabled: true,
    models: [
      { id: "claude-sonnet-4-5", type: "对话" },
      { id: "claude-haiku-4-5", type: "对话" },
    ],
  },
  {
    name: "Gemini",
    endpoint: "https://generativelanguage.googleapis.com",
    credential: credentials[1]!,
    enabled: true,
    models: [
      { id: "gemini-2.5-pro", type: "对话" },
      { id: "gemini-2.5-flash", type: "对话" },
      { id: "gemini-embedding-001", type: "嵌入" },
    ],
  },
  {
    name: "Ollama",
    endpoint: "http://localhost:11434",
    credential: credentials[2]!,
    enabled: false,
    models: [
      { id: "qwen3:8b", type: "对话" },
      { id: "bge-m3", type: "嵌入" },
    ],
  },
];

export function validEndpoint(value: string) {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function sameProvider(a: Provider, b: Provider) {
  return (
    a.name === b.name &&
    a.enabled === b.enabled &&
    a.endpoint === b.endpoint &&
    a.credential === b.credential &&
    a.models.length === b.models.length &&
    a.models.every(({ id, type }, i) => id === b.models[i]?.id && type === b.models[i]?.type)
  );
}
