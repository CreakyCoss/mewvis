import type {
  CommandRegistry,
  CommandHandler,
} from "../../transport/commands/registry.js";
import type { LlmSettingsService } from "./llm-service.js";
import type { AgentSettingsService } from "./agents-service.js";
import type { AppearanceSettingsService } from "./appearance.js";
import { settingsOperation } from "../../storage/config/database.js";
import { invalid, object, onlyKeys } from "../../shared/validation.js";
import { discoverProviderModels } from "./model-discovery.js";

export function registerSettingsCommands(
  registry: CommandRegistry,
  llm: LlmSettingsService,
  agents: AgentSettingsService,
  appearance: AppearanceSettingsService,
) {
  registry.register("discover_provider_models", (args, context) => {
    onlyKeys(args, ["input"]);
    return discoverProviderModels(object(args.input), context?.signal);
  });
  const read =
    (work: () => unknown): CommandHandler =>
    (args) => {
      onlyKeys(args, []);
      return work();
    };
  const save =
    (work: (input: ReturnType<typeof object>) => unknown): CommandHandler =>
    (args) => {
      onlyKeys(args, ["input"]);
      return work(object(args.input));
    };
  const remove =
    (work: (id: unknown) => unknown): CommandHandler =>
    (args) => {
      onlyKeys(args, ["id"]);
      return work(args.id);
    };
  const handlers: Record<string, CommandHandler> = {
    get_appearance_settings: read(() => appearance.read()),
    save_appearance_settings: (args) => {
      onlyKeys(args, ["input", "ifAbsent"]);
      if (args.ifAbsent !== undefined && typeof args.ifAbsent !== "boolean")
        invalid("ifAbsent 必须是布尔值");
      return appearance.save(args.input, args.ifAbsent === true);
    },
    get_llm_settings: read(() => llm.read()),
    save_llm_settings: save((input) => llm.save(input)),
    get_agent_templates: read(() => agents.templates()),
    add_agent_from_template: (args) => {
      onlyKeys(args, ["templateId"]);
      return agents.addTemplate(args.templateId);
    },
    reset_agent: remove((id) => agents.resetAgent(id)),
    get_agent_settings: read(() => agents.read()),
    save_agent: save((input) => agents.saveAgent(input)),
    delete_agent: remove((id) => agents.deleteAgent(id)),
  };
  for (const [name, handler] of Object.entries(handlers)) {
    registry.register(name, (args) => settingsOperation(() => handler(args)));
  }
}
