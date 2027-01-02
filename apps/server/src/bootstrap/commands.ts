import { nonempty, object, onlyKeys } from "../shared/validation.js";
import type { Services } from "./services.js";
import { CommandRegistry } from "../transport/commands/registry.js";
import { registerModule } from "../transport/commands/register.js";
import { commandNames } from "../modules/agent/host.js";
import { registerSettingsCommands } from "../modules/settings/commands.js";
import { registerWorkspaceCommands } from "../modules/workspaces/commands.js";
import { applicationsBare } from "../modules/applications/service.js";

/** One explicit command catalog; registration never opens databases or starts workers. */
export function registerCommands(services: Services) {
  const commands = new CommandRegistry();
  for (const name of commandNames)
    commands.register(name, (args) => services.agent.invoke(name, args));
  registerSettingsCommands(
    commands,
    services.settings.llm,
    services.settings.agents,
    services.settings.appearance,
  );
  registerWorkspaceCommands(commands, services.workspaces);
  registerModule(commands, services.files.commands());
  registerModule(commands, services.plugins.commands());
  registerModule(commands, services.chats.commands());
  registerModule(commands, services.versionControl.commands());
  registerModule(commands, services.skills.commands(), ["get_skills"]);
  registerModule(commands, services.sandbox.commands(), [
    "get_agent_runtime_sandbox_status",
    "initialize_agent_runtime_sandbox",
    "set_agent_runtime_sandbox_enabled",
  ]);
  registerModule(commands, services.databases.commands(), [
    "get_config_database_status",
    "initialize_config_database",
    "rebuild_config_database",
  ]);
  registerModule(commands, services.applications.commands(), applicationsBare);
  const frames = services.applications.pluginServices.frames;
  commands.register("supports_application_service", (args) => {
    onlyKeys(args, ["connection", "method"]);
    return frames.supports(
      nonempty(args.connection, "connection"),
      args.method,
    );
  });
  commands.register("read_application_service", (args, context) => {
    onlyKeys(args, ["connection", "request"]);
    return frames.read(
      nonempty(args.connection, "connection"),
      args.request,
      context?.signal,
    );
  });
  commands.register("disconnect_application_services", (args) => {
    onlyKeys(args, ["connection"]);
    frames.disconnect(nonempty(args.connection, "connection"));
    return null;
  });
  commands.register("get_knowledge_service_status", (args) => {
    onlyKeys(args, []);
    return services.managedKnowledge.status();
  });
  commands.register("save_knowledge_service_settings", (args) => {
    onlyKeys(args, ["input"]);
    return services.managedKnowledge.save(object(args.input));
  });
  commands.register("get_knowledge_service_connection", (args) => {
    onlyKeys(args, ["sessionId"]);
    return services.managedKnowledge.connection(args.sessionId);
  });
  for (const action of ["start", "stop", "restart"] as const) {
    commands.register(action + "_knowledge_service", (args) => {
      onlyKeys(args, []);
      return services.managedKnowledge.control(action);
    });
  }
  commands.register("open_system_dialog", (args, context) => {
    onlyKeys(args, ["input"]);
    return services.dialogs.open(object(args.input), context?.signal);
  });
  return commands;
}
