import {
  BadgeCheck,
  MessageSquare,
  Box,
  Files,
  Shapes,
  Search,
  MousePointerClick,
  CircleX,
  Layers,
  LayoutDashboard,
  Info,
  Palette,
  MoveHorizontal,
  Squircle,
  TriangleAlert,
  Type,
  Zap,
  type LucideIcon,
} from "lucide-react";

export const pages = {
  home: { label: "设计总览", icon: LayoutDashboard },
  foundations: { label: "设计基础", icon: Layers },
  colors: { label: "色彩", icon: Palette },
  type: { label: "文字排版", icon: Type },
  space: { label: "间距与尺寸", icon: MoveHorizontal },
  shape: { label: "圆角与阴影", icon: Squircle },
  motion: { label: "交互动效", icon: Zap },
  components: { label: "组件", icon: Shapes },
  patterns: { label: "页面范例", icon: Files },
  search: { label: "搜索结果", icon: Search },
} as const;

export type Page = keyof typeof pages;
export const foundations = ["colors", "type", "space", "shape", "motion"] as const satisfies readonly Page[];
export const branches = ["foundations", "components", "patterns"] as const satisfies readonly Page[];
export type Branch = (typeof branches)[number];
export const allLabels = { foundations: "全部基础", components: "全部组件", patterns: "全部范例" };

export const scenes = { library: "知识库", chat: "对话", form: "表单" };

export const feedback = [
  { key: "success", label: "成功", icon: BadgeCheck, message: "已创建知识库。" },
  { key: "info", label: "提示", icon: Info, message: "已将更改保存到草稿。" },
  { key: "warning", label: "警告", icon: TriangleAlert, message: "存在同名笔记，请检查标题。" },
  { key: "error", label: "错误", icon: CircleX, message: "请填写笔记标题。" },
] as const;

export const colorGroups = {
  surface: "界面",
  action: "交互",
  status: "状态",
  sidebar: "侧栏",
  chart: "图表",
} as const;

export const colors = {
  surface: [
    ["background", "页面背景"],
    ["foreground", "主要文字"],
    ["surface", "次级表面"],
    ["surface-raised", "抬升表面"],
    ["card", "卡片背景"],
    ["card-foreground", "卡片文字"],
    ["popover", "浮层背景"],
    ["popover-foreground", "浮层文字"],
    ["muted", "弱化背景"],
    ["muted-foreground", "次要文字"],
    ["border", "分隔线"],
    ["overlay", "遮罩基色"],
  ],
  action: [
    ["primary", "主操作"],
    ["primary-foreground", "主操作文字"],
    ["primary-hover", "悬停背景"],
    ["primary-pressed", "按下背景"],
    ["primary-subtle", "主色浅底"],
    ["primary-border", "主色边框"],
    ["secondary", "次级操作"],
    ["secondary-foreground", "次级操作文字"],
    ["accent", "选中背景"],
    ["accent-foreground", "选中文字"],
    ["input", "输入框边界"],
    ["ring", "焦点环"],
    ["brand-pop", "品牌强调"],
  ],
  status: [
    ...feedback.flatMap(
      ({ key, label }) =>
        [
          [key, label],
          [`${key}-foreground`, `${label}文字`],
          [`${key}-subtle`, `${label}浅底`],
          [`${key}-border`, `${label}边框`],
        ] as const,
    ),
    ["destructive", "破坏性操作"],
    ["destructive-foreground", "破坏性操作文字"],
  ],
  sidebar: [
    ["sidebar", "侧栏背景"],
    ["sidebar-foreground", "侧栏文字"],
    ["sidebar-primary", "侧栏主色"],
    ["sidebar-primary-foreground", "侧栏主色文字"],
    ["sidebar-accent", "选中背景"],
    ["sidebar-accent-foreground", "选中文字"],
    ["sidebar-border", "侧栏分隔线"],
    ["sidebar-ring", "侧栏焦点"],
  ],
  chart: [
    ["chart-1", "图表一"],
    ["chart-2", "图表二"],
    ["chart-3", "图表三"],
    ["chart-4", "图表四"],
    ["chart-5", "图表五"],
  ],
} as const satisfies Record<keyof typeof colorGroups, readonly (readonly [string, string])[]>;

export type ColorName = (typeof colors)[keyof typeof colors][number][0];
export const typography = [
  ["text-title", "内容标题", 600],
  ["page-header-title", "工作台页头", 600],
  ["text-body", "正文内容", 400],
  ["text-label", "控件标签", 500],
  ["text-caption", "辅助说明", 400],
] as const;

export const corners = [
  ["radius-tag", "标签"],
  ["radius-control", "控件"],
  ["radius", "基准"],
  ["radius-panel", "面板"],
] as const;

export const icons = ["icon-size-sm", "icon-size", "icon-size-lg", "icon-size-xl"] as const;

export const lengths = [
  ...corners.map(([name]) => name),
  ...icons,
  "space-group",
  "space-inset",
  "control-height",
  "touch-target",
  "focus-ring-width",
  "focus-ring-offset",
  "spacing",
] as const;

export const shadows = [
  ["shadow-card", "静态卡片", Box],
  ["shadow-floating", "浮层与菜单", Layers],
  ["shadow-composer", "消息输入区", MessageSquare],
  ["shadow-primary", "主要操作", MousePointerClick],
] as const satisfies readonly (readonly [string, string, LucideIcon])[];
