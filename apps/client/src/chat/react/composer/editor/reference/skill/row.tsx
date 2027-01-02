import {
  RssIcon,
  BookOpenIcon,
  DatabaseIcon,
  FolderIcon,
  ChevronRightIcon,
  AppWindowIcon,
  BotIcon,
  SparklesIcon,
  TerminalIcon,
} from "lucide-react";
import type { ReferenceEntry } from "./options";
import { AgentOptionContent } from "../../../agent-option";

const icons = { app: AppWindowIcon, rss: RssIcon, book: BookOpenIcon, database: DatabaseIcon, folder: FolderIcon };
function PluginIcon({ name }: { name?: keyof typeof icons }) {
  const Icon = icons[name ?? "app"];
  return <Icon aria-hidden="true" className="size-4 shrink-0 text-primary" />;
}

export const ReferenceEntryContent = ({ entry }: { entry: ReferenceEntry }) => (
  <>
    {entry.kind === "agent" ? (
      <BotIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
    ) : entry.kind === "plugin" ? (
      <PluginIcon name={entry.option.icon} />
    ) : entry.kind === "command" ? (
      <TerminalIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
    ) : (
      <SparklesIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
    )}
    {entry.kind === "agent" ? (
      <AgentOptionContent label={entry.name} category={entry.category} description={entry.description} />
    ) : (
      <span className="min-w-0 flex-1" title={entry.description}>
        <span className="block truncate text-sm font-medium">{entry.kind === "skill" ? entry.label : entry.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {entry.description ||
            (entry.kind === "command"
              ? entry.commandId
              : entry.kind === "plugin"
                ? entry.option.pluginName
                : entry.skillKey)}
        </span>
      </span>
    )}
    {entry.kind === "plugin" && entry.path.length < entry.option.levels.length && (
      <ChevronRightIcon className="size-3.5 text-muted-foreground" />
    )}
  </>
);
