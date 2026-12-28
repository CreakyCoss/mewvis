import { useContext, useEffect, useState } from "react";
import { APP_DISPLAY_NAME } from "@mewvis/product-config";
import { Menu, Monitor, Moon, RotateCcw, SlidersHorizontal, Sun, X } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "design-system/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "design-system/components/ui/select";
import {
  appearancePresets,
  defaultAppearance,
  type AppearanceScheme,
  type AppearanceSettings,
  type ResolvedAppearance,
} from "design-system/lib/appearance";
import { AppearanceAdjustments } from "design-system/preview";
import { navigation, pages, type Page } from "./catalog";
import { presets } from "./appearance";
import { Navigate, useMedia } from "./ui";

export function Navigation({ page, close }: { page: Page; close?: () => void }) {
  const navigate = useContext(Navigate);
  function visit(target: Page) {
    navigate(target);
    close?.();
  }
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
      {navigation.map((group) => (
        <div key={group.heading} className="grid gap-1">
          {group.heading && <div className="lab-nav-heading">{group.heading}</div>}
          {group.pages.map((key) => {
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
          })}
        </div>
      ))}
    </nav>
  );
}

function MobileNavigation({ page }: { page: Page }) {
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
        <Navigation page={page} close={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

interface EditorProps {
  settings: AppearanceSettings;
  setDraft: (value: AppearanceSettings | null) => void;
  appearance: ResolvedAppearance;
  reset: () => void;
  dirty: boolean;
  followsHost: boolean;
}

export function Editor({
  settings,
  setDraft,
  appearance,
  reset,
  dirty,
  followsHost,
  close,
}: EditorProps & { close?: () => void }) {
  const corrected = !followsHost && appearance.tokens["--primary"] !== appearance.values[appearance.mode];
  return (
    <>
      {close && (
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-body font-semibold">试调样式</h2>
          <Button variant="ghost" size="icon-sm" aria-label="关闭试调" onClick={close}>
            <X />
          </Button>
        </div>
      )}
      <p className="text-caption text-muted-foreground">仅影响本次预览，关闭应用后还原。</p>
      <AppearanceAdjustments embedded settings={settings} onChange={setDraft} />
      {corrected && (
        <p role="status" className="text-caption text-muted-foreground">
          为保证文字对比度，当前主色已校正为 {appearance.tokens["--primary"].toUpperCase()}。
        </p>
      )}
      <Button variant="outline" onClick={reset} disabled={!dirty}>
        <RotateCcw />
        还原宿主样式
      </Button>
    </>
  );
}

const schemes = [
  ["light", "浅色", Sun],
  ["dark", "深色", Moon],
  ["system", "跟随宿主", Monitor],
] as const;

interface ToolbarProps extends EditorProps {
  page: Page;
  scheme: AppearanceScheme;
  hasSystemMode: boolean;
  setScheme: (value: AppearanceScheme) => void;
  editing: boolean;
  setEditing: (value: boolean) => void;
  wide: boolean;
}

export function Toolbar(props: ToolbarProps) {
  const { page, settings, followsHost, setDraft, dirty, reset, scheme, setScheme, wide, editing, setEditing } = props;
  const value = followsHost ? "host" : settings.overrides ? "custom" : settings.preset;
  const trigger = (
    <Button
      id="lab-adjust"
      aria-label="试调样式"
      aria-expanded={editing}
      onClick={wide ? () => setEditing(!editing) : undefined}
    >
      <SlidersHorizontal />
      <span className="lab-adjust-text">试调样式</span>
    </Button>
  );
  return (
    <header className="lab-toolbar">
      <div className="flex items-center gap-2">
        <MobileNavigation page={page} />
        <h1 className="text-[21px] leading-7 font-semibold tracking-tight">{pages[page].label}</h1>
        {dirty && (
          <button
            type="button"
            className="app-control-focus app-touch-target lab-restore"
            title="还原宿主样式"
            aria-label="仅预览，点击还原宿主样式"
            onClick={reset}
          >
            <RotateCcw className="size-3.5" aria-hidden />
            <span>仅预览</span>
          </button>
        )}
      </div>
      <div className="lab-tools">
        <Select
          value={value}
          onValueChange={(next) => {
            if (next === "host") setDraft(null);
            const preset = presets.find((key) => key === next);
            if (preset) setDraft({ ...defaultAppearance, preset, scheme });
          }}
        >
          <SelectTrigger aria-label="预览样式" className="lab-preset text-[13px]">
            <span className="size-3 shrink-0 rounded-full bg-primary" />
            <SelectValue>
              {value === "host" ? (
                <span>
                  宿主<span className="lab-preset-suffix">样式</span>
                </span>
              ) : value === "custom" ? (
                "自定义"
              ) : value === "default" ? (
                "默认"
              ) : (
                appearancePresets[value].name
              )}
            </SelectValue>
          </SelectTrigger>
          <SelectContent position="popper" align="start">
            <SelectItem value="host">宿主样式</SelectItem>
            {presets.map((key) => (
              <SelectItem key={key} value={key}>
                {key === "default" ? "默认" : appearancePresets[key].name}
              </SelectItem>
            ))}
            {value === "custom" && <SelectItem value="custom">自定义</SelectItem>}
          </SelectContent>
        </Select>
        <div className="lab-modes" role="group" aria-label="预览明暗模式">
          {schemes.map(([id, name, Icon]) => {
            const label = id === "system" && props.hasSystemMode ? "跟随系统" : name;
            return (
              <button
                type="button"
                key={id}
                className="app-control-focus app-touch-target"
                onClick={() => setScheme(id)}
                aria-label={label}
                title={label}
                aria-pressed={id === scheme}
              >
                <Icon aria-hidden />
              </button>
            );
          })}
        </div>
        {wide ? (
          trigger
        ) : (
          <Dialog open={editing} onOpenChange={setEditing}>
            <DialogTrigger asChild>{trigger}</DialogTrigger>
            <DialogContent className="lab-editor-dialog">
              <DialogTitle className="pr-10">试调样式</DialogTitle>
              <DialogDescription className="sr-only">选择样式后关闭面板查看效果。</DialogDescription>
              <Editor {...props} />
            </DialogContent>
          </Dialog>
        )}
      </div>
    </header>
  );
}
