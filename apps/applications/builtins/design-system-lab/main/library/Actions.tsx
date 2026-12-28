import { useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowUpRight,
  Check,
  ListChecks,
  Minus,
  MoreHorizontal,
  Plus,
  Save,
  Star,
  Trash2,
} from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { ButtonGroup, ButtonGroupText } from "design-system/components/ui/button-group";
import { Badge } from "design-system/components/ui/badge";
import { Kbd, KbdGroup } from "design-system/components/ui/kbd";
import { Toggle } from "design-system/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "design-system/components/ui/toggle-group";
import { PreviewChoices } from "design-system/preview";

const states = { normal: "默认", hover: "悬停", pressed: "按下", focus: "焦点", disabled: "禁用" };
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
  return (
    <div className="grid w-full gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PreviewChoices label="按钮状态" options={states} value={state} onChange={setState} />
        <span className="text-caption text-muted-foreground" role="status">
          {action && "已点击「" + action + "」"}
        </span>
      </div>
      <div
        className="lab-buttons grid grid-cols-2 gap-x-2 gap-y-4 @[450px]/lab:grid-cols-3 @[860px]/lab:grid-cols-6"
        data-state={state}
      >
        {buttons.map(([variant, Icon, label]) => (
          <div key={variant} className="grid min-w-0 justify-items-center gap-2.5">
            <Button disabled={state === "disabled"} variant={variant} onClick={() => setAction(label)}>
              <Icon aria-hidden />
              {label}
            </Button>
            <code className="text-caption text-muted-foreground">{variant}</code>
          </div>
        ))}
      </div>
    </div>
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
  return (
    <Toggle variant="outline" pressed={on} onPressedChange={setOn} aria-label="收藏笔记" className="w-28">
      <Star className={on ? "fill-primary text-primary" : ""} aria-hidden />
      {on ? "已收藏" : "收藏"}
    </Toggle>
  );
}

export const actions = {
  button: <Buttons />,
  "button-group": <Zoom />,
  toggle: <Favorite />,
  "toggle-group": (
    <ToggleGroup type="single" variant="outline" spacing={0} defaultValue="left" aria-label="段落对齐">
      <ToggleGroupItem value="left" aria-label="左对齐">
        <AlignLeft />
      </ToggleGroupItem>
      <ToggleGroupItem value="center" aria-label="居中对齐">
        <AlignCenter />
      </ToggleGroupItem>
      <ToggleGroupItem value="right" aria-label="右对齐">
        <AlignRight />
      </ToggleGroupItem>
    </ToggleGroup>
  ),
  badge: (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Badge>
        <Check aria-hidden /> 已发布
      </Badge>
      <Badge variant="secondary">草稿</Badge>
      <Badge variant="outline">只读</Badge>
      <Badge variant="destructive">失败</Badge>
    </div>
  ),
  kbd: (
    <div className="flex items-center gap-3 text-label">
      快速查找
      <KbdGroup>
        <Kbd>⌘</Kbd>
        <Kbd>K</Kbd>
      </KbdGroup>
    </div>
  ),
};
