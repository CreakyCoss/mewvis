import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { ArrowLeftIcon, PlusIcon, SearchIcon } from "lucide-react";
import type { ChatResources, SearchPluginReferences } from "@mewvis/chat-contracts";
import { InputGroupButton } from "design-system/components/ui/input-group";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "design-system/components/ui/popover";
import type { ChatInputSkillOption } from "@/chat/react/types";
import { ReferenceOptionsList } from "../editor/reference/menu";
import type { SlashReferenceTrigger } from "../editor/reference/skill";
import {
  getReferenceEntries,
  referenceGroupLabel,
  type PluginEntry,
  type ReferenceEntry,
} from "../editor/reference/skill/options";
import { ReferenceEntryContent } from "../editor/reference/skill/row";

type ReferenceInsertMenuProps = {
  anchorRef: RefObject<HTMLDivElement | null>;
  skills: ChatInputSkillOption[];
  skillGroups?: ChatResources["skillGroups"];
  commands?: ChatResources["commands"];
  agents?: ChatResources["agents"];
  references?: ChatResources["references"];
  searchReferences?: SearchPluginReferences;
  disabled: boolean;
  slashTrigger: SlashReferenceTrigger | null;
  canInsertCommandAtSelection: () => boolean;
  onSelect: (entry: ReferenceEntry, trigger?: SlashReferenceTrigger) => void;
};

export type ReferenceInsertMenuHandle = {
  handleSlashKeyDown: (event: KeyboardEvent) => void;
};

export const ReferenceInsertMenu = forwardRef<ReferenceInsertMenuHandle, ReferenceInsertMenuProps>(
  function ReferenceInsertMenu(
    {
      anchorRef,
      skills,
      skillGroups = [],
      commands = [],
      agents = [],
      references = [],
      searchReferences,
      disabled,
      slashTrigger,
      canInsertCommandAtSelection,
      onSelect,
    },
    bind,
  ) {
    const [plusOpen, setPlusOpen] = useState(false);
    const [plusQuery, setPlusQuery] = useState("");
    const [dismissedSlash, setDismissedSlash] = useState<string | null>(null);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [plusIncludesCommands, setPlusIncludesCommands] = useState(true);
    const searchRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const selectedRef = useRef(false);
    const closingSlashRef = useRef(false);
    const includeCommandsRef = useRef(true);
    const slashSignature = slashTrigger
      ? `${slashTrigger.nodeKey}:${slashTrigger.start}:${slashTrigger.end}:${slashTrigger.query}:${slashTrigger.atStart}`
      : null;
    const [stack, setStack] = useState<{ entry: PluginEntry; prefix: string }[]>([]);
    const roots = useMemo(
      () =>
        getReferenceEntries([], [], [], false, "", [], references).filter(
          (entry): entry is PluginEntry => entry.kind === "plugin" && entry.option.levels.length > 0,
        ),
      [references],
    );
    const typed = slashTrigger?.query.match(/^(\S+)\s+(.*)$/);
    const matching = typed
      ? roots.filter((entry) => entry.name.toLocaleLowerCase() === typed[1].toLocaleLowerCase())
      : [];
    const direct = matching.length === 1 ? matching[0] : undefined;
    const slashOpen = Boolean(
      slashSignature &&
      slashSignature !== dismissedSlash &&
      (!/\s/.test(slashTrigger?.query ?? "") || direct || stack.length),
    );
    const mode = slashOpen ? "slash" : plusOpen ? "plus" : null;
    const open = mode !== null;
    const rawQuery = mode === "slash" ? (slashTrigger?.query ?? "") : plusQuery;
    const manual = stack.at(-1);
    const parent = manual?.entry ?? (mode === "slash" ? direct : undefined);
    const query = manual ? rawQuery.slice(manual.prefix.length).trimStart() : parent ? (typed?.[2] ?? "") : rawQuery;
    const [choices, setChoices] = useState<{ key: string; items: PluginEntry[]; error?: string }>();
    const requestKey = parent && open ? JSON.stringify([parent.target, query]) : "";
    useEffect(() => {
      if (!open || (manual && !rawQuery.startsWith(manual.prefix))) setStack((old) => (old.length ? [] : old));
    }, [open, rawQuery, manual]);
    useEffect(() => {
      if (!requestKey || !parent || !searchReferences) {
        setChoices(undefined);
        return;
      }
      let active = true;
      const timer = setTimeout(
        () => {
          void searchReferences(parent.target, query).then(
            (rows) => {
              if (!active) return;
              setChoices({
                key: requestKey,
                items: rows.map((row) => ({
                  ...parent,
                  key: parent.key + ":" + encodeURIComponent(row.id),
                  name: row.label,
                  group: parent.option.levels[parent.path.length],
                  description: [parent.option.label, ...parent.path].join(" / "),
                  path: [...parent.path, row.label],
                  target: { ...parent.target, resourceIds: [...parent.target.resourceIds, row.id] },
                })),
              });
            },
            () => {
              if (active) setChoices({ key: requestKey, items: [], error: "无法读取资源，请返回重试" });
            },
          );
        },
        query ? 130 : 0,
      );
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }, [requestKey, searchReferences, parent, query]);
    const goBack = () => {
      if (manual) setStack((old) => old.slice(0, -1));
      else setDismissedSlash(slashSignature);
      setSelectedIndex(0);
    };
    const includeCommands = mode === "slash" ? Boolean(slashTrigger?.atStart) : plusIncludesCommands;
    const types = ["智能体", "技能", ...(references.length ? ["插件引用"] : []), ...(includeCommands ? ["命令"] : [])];
    const label = `${types.slice(0, -1).join("、")}与${types.at(-1)}`;
    const triggerLabel = references.length ? "引用智能体、技能、插件资源或命令" : "引用智能体、技能或命令";
    const virtualAnchorRef = useRef({
      getBoundingClientRect: () => anchorRef.current?.getBoundingClientRect() ?? new DOMRect(),
    });
    const mainEntries = useMemo(
      () => getReferenceEntries(skills, skillGroups, commands, includeCommands, query, agents, references),
      [skills, skillGroups, commands, includeCommands, query, agents, references],
    );

    const ready = choices?.key === requestKey;
    const entries = parent ? (ready ? choices.items : []) : mainEntries;
    const emptyText = parent ? (!ready ? "正在读取…" : choices.error || "没有匹配的资源") : `没有匹配的${label}`;
    useEffect(() => {
      if (!slashTrigger) setDismissedSlash(null);
    }, [slashTrigger]);

    useEffect(() => setSelectedIndex(0), [mode, query]);

    useEffect(() => {
      if (!open) return;
      const list = listRef.current;
      const item = list?.querySelector(`#insert-reference-item-${selectedIndex}`);
      if (!list || !item) return;
      const listRect = list.getBoundingClientRect();
      const itemRect = item.getBoundingClientRect();
      if (itemRect.top < listRect.top) list.scrollTop -= listRect.top - itemRect.top;
      else if (itemRect.bottom > listRect.bottom) list.scrollTop += itemRect.bottom - listRect.bottom;
    }, [open, selectedIndex]);

    const selectEntry = (entry: ReferenceEntry) => {
      if (entry.kind === "plugin") {
        if (entry.path.length < entry.option.levels.length) {
          const choice = entry;
          setStack((old) => [...old, { entry: choice, prefix: mode === "slash" ? rawQuery : "" }]);
          if (mode === "plus") setPlusQuery("");
          setSelectedIndex(0);
          return;
        }
        entry = { ...entry, name: [entry.option.label, ...entry.path].join(" / ") };
      }
      selectedRef.current = true;
      if (mode === "slash" && slashTrigger) {
        closingSlashRef.current = true;
        setDismissedSlash(slashSignature);
        onSelect(entry, slashTrigger);
      } else {
        setPlusOpen(false);
        onSelect(entry);
      }
    };

    const handleListKeyDown = (event: KeyboardEvent) => {
      if (event.nativeEvent.isComposing) return;
      if (parent && (event.key === "Escape" || (event.key === "Backspace" && !query && manual))) {
        event.preventDefault();
        event.stopPropagation();
        goBack();
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        event.stopPropagation();
        setSelectedIndex((index) => Math.min(index + 1, Math.max(entries.length - 1, 0)));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        event.stopPropagation();
        setSelectedIndex((index) => Math.max(index - 1, 0));
      } else if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        if (entries[selectedIndex]) selectEntry(entries[selectedIndex]);
      } else if (event.key === "Escape" && mode === "slash") {
        event.preventDefault();
        event.stopPropagation();
        closingSlashRef.current = true;
        setDismissedSlash(slashSignature);
      }
    };

    useImperativeHandle(bind, () => ({
      handleSlashKeyDown: (event) => {
        if (mode === "slash") handleListKeyDown(event);
      },
    }));

    return (
      <Popover
        open={open}
        onOpenChange={(next) => {
          if (next) {
            selectedRef.current = false;
            closingSlashRef.current = false;
            setPlusQuery("");
            setSelectedIndex(0);
            setPlusIncludesCommands(includeCommandsRef.current);
            setPlusOpen(true);
          } else if (mode === "slash") {
            closingSlashRef.current = true;
            setDismissedSlash(slashSignature);
          } else {
            setPlusOpen(false);
          }
        }}
      >
        {/* Remount after the composer ref is attached so Radix measures its real position. */}
        <PopoverAnchor key={open ? "open" : "closed"} virtualRef={virtualAnchorRef} />
        <PopoverTrigger asChild>
          <InputGroupButton
            type="button"
            size="icon-sm"
            aria-label={triggerLabel}
            title={triggerLabel}
            disabled={disabled || slashOpen}
            className="size-9 shrink-0 cursor-pointer rounded-lg"
            onPointerDown={() => {
              includeCommandsRef.current = canInsertCommandAtSelection();
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                includeCommandsRef.current = canInsertCommandAtSelection();
              }
            }}
          >
            <PlusIcon aria-hidden="true" className="size-4" />
          </InputGroupButton>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="start"
          sideOffset={8}
          collisionPadding={16}
          aria-label={label}
          className="max-h-[min(22rem,var(--radix-popover-content-available-height))] w-[min(30rem,calc(100vw-2rem))] gap-0 overflow-hidden p-0"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            if (mode === "plus") searchRef.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            if (selectedRef.current || closingSlashRef.current) event.preventDefault();
            closingSlashRef.current = false;
          }}
        >
          <div className="flex shrink-0 items-center gap-2 border-b border-border/70 px-3 py-2">
            <SearchIcon aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              readOnly={mode === "slash"}
              tabIndex={mode === "slash" ? -1 : undefined}
              onPointerDown={mode === "slash" ? (event) => event.preventDefault() : undefined}
              onChange={(event) => {
                setPlusQuery(event.target.value);
                setSelectedIndex(0);
              }}
              onKeyDown={handleListKeyDown}
              aria-label={`搜索${label}`}
              placeholder={mode === "slash" ? "继续输入以搜索" : `搜索${label}`}
              className="h-6 min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>
          {parent && (
            <button
              type="button"
              className="flex w-full items-center gap-1.5 px-3 py-1 text-xs text-muted-foreground hover:text-foreground"
              onMouseDown={(event) => event.preventDefault()}
              onClick={goBack}
            >
              <ArrowLeftIcon className="size-3.5" />
              <span className="truncate">{[parent.option.label, ...parent.path].join(" / ")}</span>
            </button>
          )}
          <div
            ref={listRef}
            role="listbox"
            aria-label={label}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
          >
            <ReferenceOptionsList
              options={entries}
              emptyText={emptyText}
              selectedIndex={selectedIndex}
              selectOption={selectEntry}
              setHighlightedIndex={setSelectedIndex}
              renderOption={(entry) => <ReferenceEntryContent entry={entry} />}
              getGroupLabel={referenceGroupLabel}
              optionIdPrefix="insert-reference-item"
              className="p-1.5 pr-4"
            />
          </div>
        </PopoverContent>
      </Popover>
    );
  },
);
