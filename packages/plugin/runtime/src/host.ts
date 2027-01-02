import type {
  ApplicationRuntimeResources,
  ApplicationSkillDefinition,
  ApplicationSkillSummary,
  ApplicationSkillViewOptions,
  ApplicationToolCall,
  ApplicationToolResult,
  ApplicationToolSchema,
  RuntimeApplication,
} from "./contracts.js";
import {
  CordisApplicationHost,
  type CordisApplicationHostOptions,
} from "./cordis-host.js";
import { existsSync } from "node:fs";
import { dirname } from "node:path";

export type ApplicationHostOptions = CordisApplicationHostOptions;

export class ApplicationHost {
  private readonly declarations = new Map<
    string,
    { tools: Set<string>; skills: Set<string> }
  >();
  private constructor(private readonly cordis: CordisApplicationHost) {}

  static async create(options: ApplicationHostOptions = {}) {
    return new ApplicationHost(await CordisApplicationHost.create(options));
  }

  get applicationIds(): readonly string[] {
    return this.cordis.applicationIds;
  }

  async load(application: RuntimeApplication) {
    if (!application.entry.trim()) throw new Error("应用缺少入口");
    const tools = new Set(this.toolSchemas().map((tool) => tool.name));
    const skills = new Set(
      (await this.listSkills()).map((skill) => skill.name),
    );
    await this.cordis.loadSpecifier(
      application.id,
      application.entry,
      application.config ?? undefined,
    );
    this.declarations.set(application.id, {
      tools: new Set(
        this.toolSchemas()
          .filter((tool) => !tools.has(tool.name))
          .map((tool) => tool.name),
      ),
      skills: new Set(
        (await this.listSkills())
          .filter((skill) => !skills.has(skill.name))
          .map((skill) => skill.name),
      ),
    });
  }

  async unload(id: string) {
    const removed = await this.cordis.unload(id);
    this.declarations.delete(id);
    return removed;
  }

  readProvider(id: string): unknown {
    return this.cordis.readProvider(id);
  }

  async runtimeResources(
    id: string,
    options?: ApplicationSkillViewOptions,
  ): Promise<ApplicationRuntimeResources> {
    const names = this.declarations.get(id);
    if (!names) throw new Error(`应用未加载：${id}`);
    const skills: ApplicationRuntimeResources["skills"][number][] = [];
    for (const summary of await this.listSkills(options)) {
      if (!names.skills.has(summary.name)) continue;
      const skill = await this.getSkill(summary.name, options);
      const baseDir =
        skill?.resourceBase?.kind === "directory"
          ? skill.resourceBase.path
          : skill?.path && existsSync(skill.path)
            ? dirname(skill.path)
            : undefined;
      if (skill)
        skills.push({
          name: skill.name,
          description: skill.description,
          content: skill.content,
          modelInvocable: skill.invocation.modelInvocable,
          ...(baseDir ? { baseDir } : {}),
        });
    }
    return {
      id,
      // Scope belongs to the host. Only the public tool schema travels to the Agent.
      tools: this.toolSchemas()
        .filter((tool) => names.tools.has(tool.name))
        .map(({ scope: _scope, ...schema }) => schema),
      skills,
    };
  }

  toolSchemas(): ApplicationToolSchema[] {
    return this.cordis.toolSchemas();
  }

  executeTool(call: ApplicationToolCall): Promise<ApplicationToolResult> {
    return this.cordis.executeTool(call);
  }

  listSkills(
    options?: ApplicationSkillViewOptions,
  ): Promise<ApplicationSkillSummary[]> {
    return this.cordis.listSkills(options);
  }

  getSkill(
    name: string,
    options?: ApplicationSkillViewOptions,
  ): Promise<ApplicationSkillDefinition | undefined> {
    return this.cordis.getSkill(name, options);
  }

  dispose() {
    this.declarations.clear();
    return this.cordis.dispose();
  }
}
