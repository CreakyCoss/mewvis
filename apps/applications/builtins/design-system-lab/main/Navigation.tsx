import { useEffect, useId, useRef, useState, type ReactElement } from "react";
import { APP_DISPLAY_NAME } from "@mewvis/product-config";
import {
  Columns2,
  FolderOpen,
  FileText,
  Settings2,
  ChartNoAxesColumn,
  ChevronDown,
  ChevronRight,
  Compass,
  Grid2X2,
  Layers2,
  Table2,
  LayoutPanelLeft,
  Menu,
  MessageCircle,
  Monitor,
  Moon,
  Palette,
  Shapes,
  SlidersHorizontal,
  Sparkles,
  SquareStack,
  Sun,
  TextCursorInput,
  X,
  type LucideIcon,
} from "lucide-react";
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
import { collections, foundations, pages, type Page } from "./catalog";
import { presets, type Preset } from "./appearance";
import { useMedia } from "./ui";
import { groups } from "./library/catalog";
import { patterns } from "./patterns/catalog";
import type { LabNavigation } from "./useLabNavigation";

const categoryIcons: Record<string, LucideIcon> = {
  通用: Shapes,
  数据录入: TextCursorInput,
  导航: Compass,
  数据展示: ChartNoAxesColumn,
  反馈: MessageCircle,
  浮层: SquareStack,
  布局: LayoutPanelLeft,
  "AI Elements": Sparkles,
};

type NavigationProps = { navigation: LabNavigation; close?: () => void };

function CollectionSwitch({ page, navigate }: Pick<LabNavigation, "page" | "navigate">) {
  return (
    <div className="lab-collections" role="group" aria-label="组件与范例">
      {collections.map((key) => (
        <button
          type="button"
          key={key}
          className="app-control-focus app-touch-target"
          aria-pressed={page === key}
          onClick={() => navigate(key)}
        >
          {pages[key].label}
        </button>
      ))}
    </div>
  );
}

export function Navigation({ navigation, close }: NavigationProps) {
  const { page, expanded, setExpanded, pattern, collection, currentGroup, searching, detail } = navigation;
  const groupId = useId();
  const Chevron = expanded ? ChevronDown : ChevronRight;
  function visit(target: Page, category?: string) {
    navigation.navigate(target, category);
    close?.();
  }
  function pageLink(key: Page) {
    const { icon: Icon, label } = pages[key];
    return (
      <button
        type="button"
        key={key}
        aria-current={key === page ? "page" : undefined}
        className="app-control-focus app-touch-target lab-nav-item"
        onClick={() => visit(key)}
      >
        <Icon aria-hidden />
        {label}
      </button>
    );
  }
  const categories = [
    {
      title: "",
      count: groups.reduce((sum, group) => sum + group.items.length, 0),
    },
    ...groups.map(({ title, items }) => ({ title, count: items.length })),
  ];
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
      <div className="lab-nav-body">
        {pageLink("home")}
        <button
          type="button"
          className="app-control-focus app-touch-target lab-nav-item"
          aria-expanded={expanded}
          aria-controls={groupId}
          onClick={() => setExpanded(!expanded)}
        >
          <Layers2 aria-hidden />
          设计基础
          <Chevron className="ml-auto size-icon-sm" aria-hidden />
        </button>
        <div hidden={!expanded} id={groupId} className="lab-foundations">
          {foundations.map(pageLink)}
        </div>
        <div className="lab-collection-nav">
          <CollectionSwitch page={page} navigate={visit} />
        </div>
        {collection === "components" && (
          <div role="group" aria-label="组件分类" className="lab-categories">
            {categories.map(({ title, count }) => {
              const Icon = categoryIcons[title] ?? Grid2X2;
              const active = (!searching || detail !== null) && currentGroup === title;
              return (
                <button
                  type="button"
                  key={title}
                  aria-current={active ? "page" : undefined}
                  className="app-control-focus app-touch-target lab-nav-item"
                  onClick={() => visit(collection, title)}
                >
                  <Icon aria-hidden />
                  {title || "全部组件"}
                  <span aria-hidden className="ml-auto text-xs tabular-nums">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {collection === "patterns" && (
          <div role="group" aria-label="范例分类" className="lab-categories">
            {patterns.map(({ id, title }) => {
              const Icon = {
                management: Table2,
                applications: Table2,
                agents: Grid2X2,
                appearance: Palette,
                models: Columns2,
                split: Columns2,
                settings: Settings2,
                files: FolderOpen,
                detail: FileText,
              }[id];
              return (
                <button
                  type="button"
                  key={id}
                  className={"app-control-focus app-touch-target lab-nav-item" + (id === "management" ? " mt-3" : "")}
                  aria-current={pattern.id === id ? "page" : undefined}
                  onClick={() => visit("patterns", id)}
                >
                  <Icon aria-hidden />
                  {title}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {pageLink("compare")}
    </nav>
  );
}

function MobileNavigation({ navigation }: NavigationProps) {
  const [open, setOpen] = useState(false);
  const wide = useMedia("(min-width: 860px)");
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
  return (
    <header className="lab-toolbar" data-collection={navigation.collection}>
      <MobileNavigation navigation={navigation} />
      {navigation.collection ? (
        <CollectionSwitch page={navigation.page} navigate={navigation.navigate} />
      ) : (
        <h1 className="text-[21px] leading-7 font-semibold tracking-tight">{pages[navigation.page].label}</h1>
      )}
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
    {
      key: "system",
      name: hasSystemMode ? "跟随系统" : "跟随宿主",
      Icon: Monitor,
    },
    { key: "light", name: "浅色", Icon: Sun },
    { key: "dark", name: "深色", Icon: Moon },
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
