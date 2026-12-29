import { useState } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Minus,
  MoreHorizontal,
  Pin,
  Plus,
  Save,
  Star,
  Trash2,
} from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { ButtonGroup, ButtonGroupText } from "design-system/components/ui/button-group";
import { Badge } from "design-system/components/ui/badge";
import { Kbd, KbdGroup } from "design-system/components/ui/kbd";
import { Switch } from "design-system/components/ui/switch";
import { Toggle } from "design-system/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "design-system/components/ui/toggle-group";
import { PreviewChoices } from "design-system/preview";

const states = {
  normal: "默认",
  hover: "悬停",
  pressed: "按下",
  focus: "焦点",
  disabled: "禁用",
};
const buttons = [
  ["default", Plus, "新建"],
  ["outline", Save, "保存草稿"],
  ["secondary", ListChecks, "检查标题"],
  ["destructive", Trash2, "清空"],
  ["ghost", MoreHorizontal, "更多"],
  ["link", ArrowUpRight, "查看详情"],
] as const;

function Buttons() {
  const [state, setState] = useState<keyof typeof states>("normal");
  const [action, setAction] = useState("");
  const [size, setSize] = useState<"sm" | "default" | "lg">("default");
  const [icon, setIcon] = useState(true);
  const [disabled, setDisabled] = useState(false);
  const [variant, setVariant] = useState<(typeof buttons)[number][0]>("default");
  return (
    <div className="grid w-full gap-6">
      <div className="overflow-hidden rounded-panel border">
        <div className="library-canvas">
          <Button size={size} variant={variant} disabled={disabled} onClick={() => setAction("新建知识库")}>
            {icon && <Plus aria-hidden />}新建知识库
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t bg-card p-4 text-label">
          <PreviewChoices
            label="按钮尺寸"
            options={{ sm: "小", default: "默认", lg: "大" }}
            value={size}
            onChange={setSize}
          />
          <label className="flex cursor-pointer items-center gap-2">
            <Switch checked={icon} onCheckedChange={setIcon} />
            图标
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <Switch checked={disabled} onCheckedChange={setDisabled} />
            禁用按钮
          </label>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-body font-semibold">样式与状态</h2>
        <PreviewChoices label="按钮状态" options={states} value={state} onChange={setState} />
      </div>
      <div
        className="lab-buttons grid grid-cols-2 gap-x-2 gap-y-4 @[450px]/lab:grid-cols-3 @[860px]/lab:grid-cols-6"
        data-state={state}
      >
        {buttons.map(([variant, Icon, label]) => (
          <div key={variant} className="grid min-w-0 justify-items-center gap-2.5">
            <Button
              disabled={state === "disabled"}
              variant={variant}
              onClick={() => {
                setVariant(variant);
                setAction(label);
              }}
            >
              <Icon aria-hidden />
              {label}
            </Button>
            <code className="text-caption text-muted-foreground">{variant}</code>
          </div>
        ))}
      </div>
      <span className="text-caption text-muted-foreground" role="status">
        {action && "已点击「" + action + "」"}
      </span>
    </div>
  );
}

function ButtonSample() {
  const [action, setAction] = useState("");
  return (
    <div className="relative flex flex-wrap items-center justify-center gap-2.5">
      <Button onClick={() => setAction("新建")}>
        <Plus aria-hidden />
        新建
      </Button>
      <Button variant="outline" onClick={() => setAction("保存草稿")}>
        保存草稿
      </Button>
      <span role="status" className="absolute top-full mt-2 text-caption text-muted-foreground">
        {action && "已点击「" + action + "」"}
      </span>
    </div>
  );
}

function DateButtons() {
  const [offset, setOffset] = useState(0);
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return (
    <ButtonGroup aria-label="日期选择">
      <Button variant="outline" size="icon" aria-label="前一天" onClick={() => setOffset(offset - 1)}>
        <ChevronLeft />
      </Button>
      <Button variant="outline" className="min-w-16" aria-label="回到今天" onClick={() => setOffset(0)}>
        {offset ? date.getMonth() + 1 + "/" + date.getDate() : "今天"}
      </Button>
      <Button variant="outline" size="icon" aria-label="后一天" onClick={() => setOffset(offset + 1)}>
        <ChevronRight />
      </Button>
    </ButtonGroup>
  );
}

function Zoom() {
  const [zoom, setZoom] = useState(100);
  return (
    <ButtonGroup aria-label="画布缩放">
      <Button variant="outline" size="icon" aria-label="缩小" disabled={zoom <= 50} onClick={() => setZoom(zoom - 10)}>
        <Minus />
      </Button>
      <ButtonGroupText className="w-20 justify-center bg-card tabular-nums" aria-live="polite">
        {zoom}%
      </ButtonGroupText>
      <Button variant="outline" size="icon" aria-label="放大" disabled={zoom >= 150} onClick={() => setZoom(zoom + 10)}>
        <Plus />
      </Button>
    </ButtonGroup>
  );
}

function Favorite() {
  const [on, setOn] = useState(false);
  const [pinned, setPinned] = useState(true);
  return (
    <div className="library-toggles flex flex-wrap justify-center gap-2">
      <Toggle variant="outline" pressed={on} onPressedChange={setOn} aria-label="收藏笔记">
        <Star className={on ? "fill-primary text-primary" : ""} aria-hidden />
        {on ? "已收藏" : "收藏"}
      </Toggle>
      <Toggle variant="outline" pressed={pinned} onPressedChange={setPinned} aria-label="置顶笔记">
        <Pin aria-hidden />
        {pinned ? "已置顶" : "置顶"}
      </Toggle>
    </div>
  );
}

export const actionThumbnails = {
  button: <ButtonSample />,
  "button-group": <DateButtons />,
};

export const actions = {
  button: <Buttons />,
  "button-group": (
    <div className="grid justify-items-center gap-5">
      <DateButtons />
      <Zoom />
    </div>
  ),
  toggle: <Favorite />,
  "toggle-group": (
    <ToggleGroup
      className="library-toggles"
      type="single"
      variant="outline"
      spacing={0}
      defaultValue="left"
      aria-label="段落对齐"
    >
      <ToggleGroupItem value="left" aria-label="左对齐">
        <AlignLeft />
      </ToggleGroupItem>
      <ToggleGroupItem value="center" aria-label="居中对齐">
        <AlignCenter />
      </ToggleGroupItem>
      <ToggleGroupItem value="right" aria-label="右对齐">
        <AlignRight />
      </ToggleGroupItem>
      <ToggleGroupItem value="justify" aria-label="两端对齐">
        <AlignJustify />
      </ToggleGroupItem>
    </ToggleGroup>
  ),
  badge: (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Badge variant="primary" className="h-6 border-transparent">
        草稿
      </Badge>
      <Badge variant="success" className="h-6 border-transparent">
        <span className="size-1.5 rounded-full bg-current" /> 已发布
      </Badge>
      <Badge variant="warning" className="h-6 border-transparent">
        待审核
      </Badge>
    </div>
  ),
  kbd: (
    <KbdGroup aria-label="Command Shift P" className="library-keys">
      <Kbd>⌘</Kbd>
      <Kbd>⇧</Kbd>
      <Kbd>P</Kbd>
    </KbdGroup>
  ),
};
