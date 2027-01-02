import { isRiskLevel } from "@mewvis/chat-contracts";
import { Ajv } from "ajv";
import type {
  MewvisToolDefinition,
  MewvisSkillDefinition,
  MewvisToolRegistry,
  MewvisSkillRegistry,
} from "@mewvis/plugin-sdk";
import type {
  ApplicationSkillDefinition,
  ApplicationToolCall,
  ApplicationToolResult,
  ApplicationToolSchema,
} from "./contracts.js";

type Output = {
  schema: object;
  render(args: unknown, value: unknown): Promise<unknown[]> | unknown[];
};

const prepare = (tool: MewvisToolDefinition) => {
  if (tool.risk !== undefined && !isRiskLevel(tool.risk))
    throw new Error("工具 risk 声明无效：" + tool.name);
  if (tool.scope !== undefined && !["workspace", "global"].includes(tool.scope))
    throw new Error("工具 scope 声明无效：" + tool.name);
  const ajv = new Ajv({ strict: false, addUsedSchema: false });
  const input = ajv.compile(tool.parameters);
  const output = tool.output as Output | undefined;
  const validate = output?.schema && ajv.compile(output.schema);
  const schema: ApplicationToolSchema = {
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
    ...(tool.risk && { risk: tool.risk }),
    ...(tool.scope && { scope: tool.scope }),
  };
  return {
    schema,
    async run({ arguments: args, signal, callId }: ApplicationToolCall) {
      signal?.throwIfAborted();
      if (!input(args)) throw new Error(ajv.errorsText(input.errors));
      const execute = tool.execute as (
        args: unknown,
        call: { signal: AbortSignal; callId: string },
      ) => unknown;
      const value = await execute.call(tool, args, {
        signal: signal ?? new AbortController().signal,
        callId,
      });
      signal?.throwIfAborted();
      if (validate && !validate(value))
        throw new Error("工具输出无效：" + ajv.errorsText(validate.errors));
      const content = output?.render ? await output.render(args, value) : [];
      return { value, content, isError: false, error: { message: "" } };
    },
  };
};

/** Each plugin gets a scoped writer. A disposer can only remove its own registration. */
export class Contributions {
  private readonly tools = new Map<string, ReturnType<typeof prepare>>();
  private readonly skills = new Map<string, ApplicationSkillDefinition>();
  scope(owner: string) {
    const disposers = new Set<() => void>();
    let closed = false;
    const add = <T>(map: Map<string, T>, key: string, value: T) => {
      if (closed || !key?.trim() || map.has(key))
        throw new Error(`插件 ${owner} 注册失败，名称无效或重复：${key}`);
      map.set(key, value);
      const dispose = () => {
        if (disposers.delete(dispose)) map.delete(key);
      };
      disposers.add(dispose);
      return dispose;
    };
    return {
      tools: {
        register: (tool: MewvisToolDefinition) =>
          add(this.tools, tool.name, prepare(tool)),
      },
      skills: {
        register: (skill: MewvisSkillDefinition) => {
          const invocation = skill.invocation as
            { modelInvocable?: boolean } | undefined;
          return add(this.skills, skill.name, {
            ...skill,
            provider: owner,
            invocation: { modelInvocable: invocation?.modelInvocable ?? true },
          });
        },
      },
      dispose() {
        closed = true;
        for (const dispose of disposers) dispose();
      },
    };
  }
  schemas() {
    return Array.from(this.tools.values(), (entry) => entry.schema);
  }
  list() {
    return Array.from(
      this.skills.values(),
      ({ content: _, ...summary }) => summary,
    );
  }
  skill(name: string) {
    return this.skills.get(name);
  }
  async execute(call: ApplicationToolCall): Promise<ApplicationToolResult> {
    try {
      const entry = this.tools.get(call.name);
      if (!entry) throw new Error("未注册的工具：" + call.name);
      return await entry.run(call);
    } catch (err) {
      return {
        isError: true,
        error: { message: err instanceof Error ? err.message : String(err) },
        value: null,
        content: [],
      };
    }
  }
}
