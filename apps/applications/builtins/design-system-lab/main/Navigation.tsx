import { useEffect, useId, useRef, useState, type ReactElement } from "react";
import { APP_DISPLAY_NAME } from "@mewvis/product-config";
import {
  ArrowLeft,
  ArrowRight,
  ChartNoAxesColumn,
  ChevronRight,
  Columns2,
  Columns3,
  Compass,
  Copy,
  FileText,
  FilePenLine,
  FolderOpen,
  LayoutGrid,
  List,
  Menu,
  MessageCircle,
  Monitor,
  Moon,
  MousePointer2,
  PanelsTopLeft,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  SquareSplitHorizontal,
  Sun,
  Table2,
  TextCursorInput,
  X,
  type LucideIcon,
} from "lucide-react";
import { groups } from "design-system/catalog";
import { SearchInput } from "design-system/components/search-input";
import { Button } from "design-system/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "design-system/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "design-system/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "design-system/components/ui/tooltip";
import {
  appearancePresets,
  defaultAppearance,
  type AppearanceSettings,
  type ResolvedAppearance,
} from "design-system/lib/appearance";
import { AppearanceAdjustments } from "design-system/preview";
import type { Pair } from "./samples";
import { allLabels, branches, foundations, pages, type Page } from "./catalog";
import { presets, type Preset } from "./appearance";
import { useMedia } from "./ui";
import { patterns, type Pattern } from "./patterns/catalog";
import type { LabNavigation } from "./useLabNavigation";

const categoryIcons: Record<string, LucideIcon> = {
  general: MousePointer2,
  layout: PanelsTopLeft,
  "ai-elements": Sparkles,
  navigation: Compass,
  entry: TextCursorInput,
  forms: FilePenLine,
  collections: Table2,
  display: ChartNoAxesColumn,
  feedback: MessageCircle,
  overlays: Copy,
};

const patternIcons: Record<Pattern["id"], LucideIcon> = {
  applications: List,
  agents: Columns3,
  appearance: SlidersHorizontal,
  models: Columns2,
  management: Table2,
  split: SquareSplitHorizontal,
  settings: Settings2,
  detail: FileText,
  files: FolderOpen,
};

type NavigationProps = { navigation: LabNavigation };

function GlobalSearch({ navigation }: NavigationProps) {
  const { search, query, main } = navigation;
  return (
    <div className="lab-search">
      <SearchInput
        ref={navigation.searchField}
        label="搜索全部"
        clearLabel="清空搜索框"
        aria-keyshortcuts="/"
        value={query}
        onChange={search}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing && query.trim()) {
            event.preventDefault();
            main.current?.querySelector<HTMLButtonElement>("[data-open]")?.click();
          }
        }}
      />
      {!query && <kbd aria-hidden>/</kbd>}
    </div>
  );
}

export function Navigation({ navigation, close }: NavigationProps & { close?: () => void }) {
  const { page, pattern, branch, category, expanded, setExpanded } = navigation;
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const { desktop } = navigation;
  useEffect(() => {
    // A search result or history jump can select an item below the fold.
    if (desktop) menu.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [desktop, page, category, pattern, navigation.item]);
  const visit = (next: Page, key?: string) => {
    navigation.navigate(next, key);
    close?.();
  };
  const link = (target: Page, label: string, Icon: LucideIcon, key?: string) => {
    const active =
      page === target &&
      (target === "components" ? category === (key ?? "") : target !== "patterns" || pattern?.id === key);
    return (
      <button
        type="button"
        key={key ?? target}
        aria-current={active ? "page" : undefined}
        className="app-control-focus app-touch-target lab-nav-item"
        onClick={() => visit(target, key)}
      >
        <span className="lab-nav-icon">
          <Icon aria-hidden />
        </span>
        {label}
      </button>
    );
  };
  return (
    <nav className="lab-nav" aria-label="设计系统">
      <button
        type="button"
        className="lab-brand app-control-focus"
        aria-label="设计系统 · 返回总览"
        onClick={() => visit("home")}
      >
        <svg viewBox="0 0 40 40" width="36" height="36" fill="currentColor" aria-hidden>
          <path d="m3 25 3-1.5 12 6q2 1 4 0l12-6 3 1.5q2.5 1.5 0 3L22 36q-2 1-4 0L3 28q-2.5-1.5 0-3" />
          <path
            className="text-primary"
            d="m3 18 3-1.5 12 6q2 1 4 0l12-6 3 1.5q2.5 1.5 0 3L22 29q-2 1-4 0L3 21q-2.5-1.5 0-3"
          />
          <path
            className="text-primary"
            opacity=".7"
            fillRule="evenodd"
            d="M18 3q2-1 4 0l15 8q2.5 1.5 0 3l-15 8q-2 1-4 0L3 14q-2.5-1.5 0-3Zm2 6-7 3.5 7 3.5 7-3.5Z"
          />
        </svg>
        <span className="grid text-left text-[16px] leading-5 font-semibold">
          设计系统
          <span className="text-[12px] leading-4 font-normal text-muted-foreground">{APP_DISPLAY_NAME}</span>
        </span>
      </button>
      {desktop && <GlobalSearch navigation={navigation} />}
      <div ref={menu} className="lab-nav-body">
        {link("home", pages.home.label, pages.home.icon)}
        {branches.map((key) => {
          const { label, icon: Icon } = pages[key];
          const open = expanded[key];
          const groupId = id + "-" + key;
          return (
            <div key={key} className="lab-branch" data-expanded={open || undefined}>
              <button
                type="button"
                className="app-control-focus app-touch-target lab-nav-item"
                aria-expanded={open}
                aria-controls={groupId}
                id={groupId + "-label"}
                data-current={branch === key || undefined}
                onClick={() => setExpanded((state) => ({ ...state, [key]: !state[key] }))}
              >
                <span className="lab-nav-icon">
                  <Icon aria-hidden />
                </span>
                {label}
                <ChevronRight className="lab-fold" aria-hidden />
              </button>
              <div
                className="lab-children"
                id={groupId}
                hidden={!open}
                role="group"
                aria-labelledby={groupId + "-label"}
              >
                {link(key, allLabels[key], LayoutGrid)}
                {key === "foundations" &&
                  foundations.map((target) => link(target, pages[target].label, pages[target].icon))}
                {key === "components" &&
                  groups.map(({ id, title }) => link(key, title, categoryIcons[id] ?? LayoutGrid, title))}
                {key === "patterns" && patterns.map(({ id, title }) => link(key, title, patternIcons[id], id))}
              </div>
            </div>
          );
        })}
      </div>
    </nav>
  );
}

function MobileNavigation({ navigation }: NavigationProps) {
  const [open, setOpen] = useState(false);
  const { desktop: wide } = navigation;
  useEffect(() => {
    if (wide) setOpen(false);
  }, [wide]);
  if (wide) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="打开导航">
          <Menu />
        </Button>
      </DialogTrigger>
      <DialogContent className="lab-nav-dialog">
        <DialogTitle className="sr-only">设计系统导航</DialogTitle>
        <DialogDescription className="sr-only">选择要查看的设计规范或组件示例。</DialogDescription>
        <Navigation navigation={navigation} close={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

interface EditorProps {
  settings: AppearanceSettings;
  setDraft: (value: AppearanceSettings | null) => void;
  appearance: ResolvedAppearance;
  dirty: boolean;
}

export function PageHeading({ navigation }: NavigationProps) {
  const { page, navigate, category, branch, pattern, item, back, forward, canGoBack, canGoForward } = navigation;
  const { desktop } = navigation;
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (
        event.isComposing ||
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        document.querySelector('[role="dialog"],[role="alertdialog"],[role="listbox"],[role="menu"]') ||
        (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable=true]"))
      )
        return;
      if (event.key === "/" && !event.altKey) {
        event.preventDefault();
        const field = navigation.searchField.current;
        field?.focus();
        field?.select();
      } else if (event.altKey && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault();
        if (event.key === "ArrowLeft") back();
        else forward();
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [back, forward, navigation.searchField]);

  const path = (key: Page, label: string, current: boolean, group?: string) =>
    current ? (
      <span>{label}</span>
    ) : (
      <button type="button" className="app-control-focus" onClick={() => navigate(key, group)}>
        {label}
      </button>
    );
  return (
    <header className="lab-toolbar">
      <MobileNavigation navigation={navigation} />
      <div className="lab-history" role="group" aria-label="浏览历史">
        <Button size="icon-sm" variant="ghost" aria-label="后退" title="后退" disabled={!canGoBack} onClick={back}>
          <ArrowLeft aria-hidden />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="前进"
          title="前进"
          disabled={!canGoForward}
          onClick={forward}
        >
          <ArrowRight aria-hidden />
        </Button>
      </div>
      <nav className="lab-path" aria-label="当前位置">
        {path("home", "设计系统", page === "home")}
        {branch && (
          <>
            <ChevronRight aria-hidden />
            {path(branch, pages[branch].label, page === branch && !category && !pattern)}
          </>
        )}
        {category && (
          <>
            <ChevronRight aria-hidden />
            {path("components", category, !item, category)}
          </>
        )}
        {page === "search" && (
          <>
            <ChevronRight aria-hidden />
            <span>{pages.search.label}</span>
          </>
        )}
      </nav>
      {!desktop && <GlobalSearch navigation={navigation} />}
    </header>
  );
}

export function Editor({ settings, setDraft, appearance, dirty, close }: EditorProps & { close?: () => void }) {
  const corrected = dirty && appearance.tokens["--primary"] !== appearance.values[appearance.mode];
  return (
    <>
      <div className="grid gap-1">
        {close && (
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-body font-semibold">试调样式</h2>
            <Button autoFocus variant="ghost" size="icon-sm" aria-label="关闭试调" onClick={close}>
              <X />
            </Button>
          </div>
        )}
        <p className="text-caption text-muted-foreground">仅影响本次预览，关闭应用后还原。</p>
      </div>
      <AppearanceAdjustments embedded settings={settings} onChange={setDraft} />
      {corrected && (
        <p role="status" className="text-caption text-muted-foreground">
          为保证文字对比度，当前主色已校正为 {appearance.tokens["--primary"].toUpperCase()}。
        </p>
      )}
    </>
  );
}

function ToolHint({ label, children }: { label: string; children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="top" collisionPadding={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function Swatch({ light, dark }: { light: string; dark: string }) {
  return <span aria-hidden className="lab-swatch" style={{ color: light, backgroundColor: dark }} />;
}

interface PreviewToolsProps extends EditorProps {
  pair: Pair;
  hasSystemMode: boolean;
  editing: boolean;
  setEditing: (value: boolean) => void;
  wide: boolean;
}

function presetLabel(value: Preset | "host" | "custom") {
  if (value === "host") return "宿主样式";
  if (value === "custom") return "自定义";
  return value === "default" ? "默认" : appearancePresets[value].name;
}

function PresetPicker({
  settings,
  dirty,
  setDraft,
  pair,
}: Pick<PreviewToolsProps, "settings" | "dirty" | "setDraft" | "pair">) {
  const value = !dirty ? "host" : settings.overrides ? "custom" : settings.preset;
  const label = presetLabel(value);
  const restoringFocus = useRef(false);
  function select(next: string) {
    if (next === "host") return setDraft(null);
    const preset = presets.find((key) => key === next);
    if (preset) setDraft({ ...defaultAppearance, preset, scheme: settings.scheme });
  }
  return (
    <Select value={value} onValueChange={select}>
      <ToolHint label={"预览样式 · " + label}>
        <SelectTrigger
          aria-label={"预览样式，" + label}
          className="lab-preset gap-1.5 text-sm font-medium shadow-none [&>svg]:hidden"
          onFocus={(event) => {
            // Let Select restore focus without reopening the tooltip and consuming Escape.
            if (restoringFocus.current) {
              restoringFocus.current = false;
              event.preventDefault();
            }
          }}
        >
          <Swatch light={pair.light.color.primary} dark={pair.dark.color.primary} />
          <SelectValue>{label}</SelectValue>
        </SelectTrigger>
      </ToolHint>
      <SelectContent
        position="popper"
        side="top"
        align="start"
        collisionPadding={8}
        onCloseAutoFocus={() => {
          restoringFocus.current = true;
        }}
      >
        <SelectItem value="host">宿主样式</SelectItem>
        {presets.map((key) => (
          <SelectItem key={key} value={key} textValue={presetLabel(key)}>
            <Swatch light={appearancePresets[key].light} dark={appearancePresets[key].dark} />
            {presetLabel(key)}
          </SelectItem>
        ))}
        {value === "custom" && <SelectItem value="custom">自定义</SelectItem>}
      </SelectContent>
    </Select>
  );
}

function ModePicker({
  settings,
  setDraft,
  hasSystemMode,
}: Pick<PreviewToolsProps, "settings" | "setDraft" | "hasSystemMode">) {
  // Three separate touch targets fit in the bottom bar but not in a narrow sidebar.
  const touchRail = useMedia("(min-width: 860px) and (pointer: coarse)");
  const modes = [
    { key: "light", name: "浅色", Icon: Sun },
    { key: "dark", name: "深色", Icon: Moon },
    {
      key: "system",
      name: hasSystemMode ? "跟随系统" : "跟随宿主",
      Icon: Monitor,
    },
  ] as const;
  if (touchRail) {
    const current = modes.find(({ key }) => key === settings.scheme) ?? modes[0];
    return (
      <Select
        value={settings.scheme}
        onValueChange={(next) => {
          const mode = modes.find(({ key }) => key === next);
          if (mode) setDraft({ ...settings, scheme: mode.key });
        }}
      >
        <SelectTrigger className="lab-mode-picker shadow-none" aria-label={"预览明暗模式，" + current.name}>
          <current.Icon aria-hidden />
        </SelectTrigger>
        <SelectContent position="popper" side="top" align="center" collisionPadding={8}>
          {modes.map(({ key, name, Icon }) => (
            <SelectItem key={key} value={key}>
              <Icon aria-hidden />
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }
  return (
    <div className="lab-modes" role="group" aria-label="预览明暗模式">
      {modes.map(({ key, name, Icon }) => (
        <ToolHint key={key} label={name}>
          <button
            type="button"
            className="app-control-focus app-touch-target"
            onClick={() => setDraft({ ...settings, scheme: key })}
            aria-label={name}
            aria-pressed={key === settings.scheme}
          >
            <Icon aria-hidden />
          </button>
        </ToolHint>
      ))}
    </div>
  );
}

export function PreviewTools(props: PreviewToolsProps) {
  const { wide, editing, setEditing } = props;
  const trigger = (
    <Button
      id="lab-adjust"
      variant="ghost"
      className="lab-adjust gap-2 px-3 text-sm"
      aria-label="试调样式"
      aria-expanded={editing}
      aria-controls={wide && editing ? "lab-editor" : undefined}
      onClick={wide ? () => setEditing(!editing) : undefined}
    >
      <SlidersHorizontal aria-hidden />
      <span className="lab-adjust-text">
        试调<span>样式</span>
      </span>
    </Button>
  );
  return (
    <TooltipProvider delayDuration={300}>
      <div className="lab-tools" role="group" aria-label="预览工具">
        <PresetPicker {...props} />
        <span className="lab-tool-divider" aria-hidden />
        <ModePicker {...props} />
        <span className="lab-tool-divider" aria-hidden />
        {wide ? (
          <ToolHint label={editing ? "关闭试调" : "试调样式"}>{trigger}</ToolHint>
        ) : (
          <Dialog open={editing} onOpenChange={setEditing}>
            <ToolHint label="试调样式">
              <DialogTrigger asChild>{trigger}</DialogTrigger>
            </ToolHint>
            <DialogContent className="lab-editor-dialog">
              <DialogTitle className="pr-10">试调样式</DialogTitle>
              <DialogDescription className="sr-only">选择样式后关闭面板查看效果。</DialogDescription>
              <Editor {...props} />
            </DialogContent>
          </Dialog>
        )}
      </div>
    </TooltipProvider>
  );
}
