import { sample } from "./sample.ts";
import { aiSections } from "./ai-elements.ts";
import { pageHeaderSample, switchSample } from "./configurable.ts";

const react = 'import { useState } from "react";';
const reactButton = react + '\nimport { Button } from "design-system/components/ui/button";';
const selectionImport = 'import { useSelection } from "design-system/hooks/use-selection";';
const selectionSetup = `const rows = [{ id: 1, name: "草稿", count: 3 }, { id: 2, name: "归档", count: 5 }];
const selection = useSelection({ visibleKeys: rows.map(row => row.id) });`;

export const layoutSections = [
  {
    title: "区域组合",
    description: "切换上下排列、顶部通栏或右栏通高。在同一块内容区里试用表格、表单和 AI 问答。",
    items: [
      sample(
        "pane",
        "内容区域",
        "Pane",
        `<Stack gap="none" className="h-80">
  {layout === "top" && header}
  {layout === "rows" ? <>{header}{body}</> : (
    <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
      <ResizablePanel minSize="40%">
        <Stack gap="none" className="h-full">
          {layout === "rail" && header}
          {body}
        </Stack>
      </ResizablePanel>
      <ResizableHandle withHandle aria-label="调节右栏宽度" />
      <ResizablePanel defaultSize="32%" minSize="20%">
        <Pane scroll className="h-full">文档详情</Pane>
      </ResizablePanel>
    </ResizablePanelGroup>
  )}
</Stack>`,
        {
          directory: "layout/",
          keywords: "区域 上下 左右 右栏 顶部通栏 拖拽 留白 内边距 padding margin gap 布局",
          extra: `import { useState } from "react";
import { Stack } from "design-system/components/layout/stack";
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from "design-system/components/ui/resizable";`,
          setup: `const [layout, setLayout] = useState("top");
const header = (
  <Pane className="shrink-0 border-b">
    <select aria-label="区域排列" value={layout} onChange={e => setLayout(e.target.value)}>
      <option value="rows">上下</option>
      <option value="top">顶部通栏</option>
      <option value="rail">右栏通高</option>
    </select>
  </Pane>
);
const body = <Pane scroll className="flex-1">放入表格、表单或任意内容</Pane>;`,
        },
      ),
    ],
  },
  {
    title: "基础布局",
    description: "用容器和间距令牌控制留白，用排列、网格、滚动和拖拽分配空间。",
    items: [
      sample(
        "stack",
        "线性排列",
        "Stack",
        `<Stack>
  <h3>发布范围</h3>
  <Stack direction="row">
    <Button variant="outline">仅自己</Button>
    <Button>团队可见</Button>
  </Stack>
</Stack>`,
        {
          directory: "layout/",
          keywords: "水平 垂直 Space 间距",
          extra: 'import { Button } from "design-system/components/ui/button";',
        },
      ),
      sample(
        "flex",
        "弹性布局",
        "Flex",
        `<Flex align="center" gap="sm">
  <span className="shrink-0">文件名</span>
  <span className="min-w-0 flex-1 truncate">会议记录.md</span>
  <span className="shrink-0">12 KB</span>
</Flex>`,
        {
          directory: "layout/",
          keywords: "行 列 弹性 布局 自适应 对齐 inline-flex",
        },
      ),
      sample(
        "grid",
        "自适应网格",
        "Grid",
        `<Grid columns={3} minColumnWidth="12rem">
  {["文档", "素材", "草稿"].map(name => (
    <div key={name} className="rounded-panel border p-inset">{name}</div>
  ))}
</Grid>`,
        {
          directory: "layout/",
          keywords: "Grid 栅格 卡片 自动换行",
        },
      ),
      sample(
        "container",
        "内容容器",
        "Container",
        `<Container width="readable">
  <p>让长文在宽屏下也保持舒适的行宽。</p>
</Container>`,
        {
          directory: "layout/",
          keywords: "容器 限宽 居中 页面边距",
        },
      ),
      sample("separator", "分割线", "Divider", '<Divider orientation="horizontal" />', {
        keywords: "分隔线 Separator",
      }),
      sample(
        "scroll-area",
        "滚动区域",
        "ScrollArea",
        `<ScrollArea className="h-32">
  {Array.from({ length: 12 }, (_, i) => <p key={i}>第 {i + 1} 篇</p>)}
</ScrollArea>`,
        { keywords: "滚动条" },
      ),
      sample(
        "resizable",
        "可调面板",
        "ResizablePanelGroup, ResizablePanel, ResizableHandle",
        `<ResizablePanelGroup orientation="horizontal" className="min-h-24">
  <ResizablePanel>目录</ResizablePanel>
  <ResizableHandle withHandle />
  <ResizablePanel>内容</ResizablePanel>
</ResizablePanelGroup>`,
        {
          keywords: "可调整 分栏 拖动 拉伸",
        },
      ),
      sample(
        "aspect-ratio",
        "宽高比",
        "AspectRatio",
        '<AspectRatio ratio={16 / 9} className="grid place-items-center bg-muted">16 ∶ 9</AspectRatio>',
        { keywords: "比例 图片" },
      ),
      sample(
        "direction",
        "排版方向",
        "DirectionProvider",
        `<DirectionProvider dir="rtl">
  <div dir="rtl">من اليمين إلى اليسار</div>
</DirectionProvider>`,
        { keywords: "从右到左 RTL LTR 文字" },
      ),
    ],
  },
  {
    title: "可选组合",
    description: "需要统一页头边距或在窄屏切换主从区域时，可直接使用这些组合。",
    items: [
      sample(
        "page-layout",
        "页面布局",
        "Page",
        `<div className="h-80">
  <Page header={<PageHeader variant="plain" title="项目" />}
    aside={<Section variant="panel" title="属性">团队可见</Section>}
    footer={<StatusBar>共 3 项</StatusBar>}>
    <Section title="最近更新">可滚动的正文</Section>
  </Page>
</div>`,
        {
          directory: "layout/",
          extra: `import { PageHeader } from "design-system/components/page-header";
import { Section } from "design-system/components/layout/section";
import { StatusBar } from "design-system/components/layout/status-bar";`,
          keywords: "PageLayout CollectionPage 页头 页脚 滚动 宽度 工作台 详情 属性侧栏",
        },
      ),
      sample(
        "split-view",
        "主从分栏",
        "SplitView, Master, Detail",
        `<div className="h-80">
  <SplitView activePane={pane} onBack={() => setPane("master")}>
    <Master>{["草稿", "归档"].map((name) => (
      <Button key={name} variant="ghost" onClick={() => {
        setCurrent(name);
        setPane("detail");
      }}>{name}</Button>
    ))}</Master>
    <Detail className="p-inset">{current}</Detail>
  </SplitView>
</div>`,
        {
          directory: "layout/",
          extra: reactButton,
          setup:
            'const [pane, setPane] = useState<"master" | "detail">("master");\nconst [current, setCurrent] = useState("草稿");',
          keywords: "主从编辑 Master Detail 详情 双栏 工作台 编辑 响应式",
        },
      ),
    ],
  },
];

type LayoutSample = (typeof layoutSections)[number]["items"][number];

const catalog = [
  {
    id: "general",
    title: "通用",
    items: [
      sample(
        "button",
        "按钮",
        "Button",
        `<Button
  type="button"
  loading={saving}
  loadingText="保存中"
  onClick={() => {
    setSaving(true);
    window.setTimeout(() => setSaving(false), 800);
  }}
>
  保存更改
</Button>`,
        {
          setup: "const [saving, setSaving] = useState(false);",
          extra: react,
          keywords: "主操作 图标 禁用 焦点 加载按钮 LoadingButton 等待 保存 提交 重试 操作",
        },
      ),
      sample(
        "button-group",
        "按钮组",
        "ButtonGroup, ButtonGroupSeparator",
        `<ButtonGroup aria-label="文档操作">
  <Button variant="outline">保存</Button>
  <ButtonGroupSeparator />
  <Button variant="outline">导出</Button>
</ButtonGroup>`,
        { keywords: "组合按钮 并列操作", extra: 'import { Button } from "design-system/components/ui/button";' },
      ),
      sample("toggle", "切换按钮", "Toggle", '<Toggle aria-label="收藏笔记" variant="outline">收藏</Toggle>', {
        keywords: "开关 选中",
      }),
      sample(
        "toggle-group",
        "切换组",
        "ToggleGroup, ToggleGroupItem",
        `<ToggleGroup type="single" defaultValue="list" aria-label="视图">
  <ToggleGroupItem value="list">列表</ToggleGroupItem>
  <ToggleGroupItem value="grid">网格</ToggleGroupItem>
</ToggleGroup>`,
        { keywords: "分段 按钮组" },
      ),
      sample("badge", "徽标", "Badge", '<Badge variant="secondary">草稿</Badge>', { keywords: "标签 状态 角标 tag" }),
      sample("kbd", "快捷键", "Kbd, KbdGroup", "<KbdGroup><Kbd>Ctrl</Kbd><Kbd>K</Kbd></KbdGroup>", {
        keywords: "键盘 按键",
      }),
      sample(
        "appearance-scope",
        "局部外观",
        "AppearanceScope",
        `<AppearanceScope appearance={resolveAppearance(defaultAppearance, "dark")}>
  <div className="bg-background p-inset text-foreground">深色示例</div>
</AppearanceScope>`,
        {
          directory: "",
          extra: 'import { defaultAppearance, resolveAppearance } from "design-system/lib/appearance";',
          keywords: "明暗 主题 容器",
        },
      ),
    ],
  },
  {
    id: "layout",
    title: "布局",
    items: layoutSections.flatMap<LayoutSample>((section) => section.items),
  },
  {
    id: "ai-elements",
    title: "AI Elements",
    items: aiSections.flatMap<(typeof aiSections)[number]["items"][number]>((section) => section.items),
  },
  {
    id: "navigation",
    title: "导航",
    items: [
      pageHeaderSample(),
      sample(
        "toolbar",
        "工具栏",
        "Toolbar",
        `<Toolbar label="编辑工具" actions={[
  { id: "pin", label: "置顶", pressed: pinned, onSelect: () => setPinned(!pinned) },
]} more={[
  { id: "reset", label: "清除置顶", disabled: !pinned, onSelect: () => setPinned(false) },
]} />`,
        {
          directory: "layout/",
          keywords: "快捷操作 编辑 键盘 导航",
          extra: 'import { useState } from "react";',
          setup: "const [pinned, setPinned] = useState(false);",
        },
      ),
      sample(
        "tabs",
        "标签页",
        "Tabs, TabsList, TabsTrigger, TabsContent",
        `<Tabs defaultValue="all">
  <TabsList aria-label="笔记">
    <TabsTrigger value="all">全部</TabsTrigger>
    <TabsTrigger value="starred">收藏</TabsTrigger>
  </TabsList>
  <TabsContent value="all">所有笔记</TabsContent>
  <TabsContent value="starred">已收藏的笔记</TabsContent>
</Tabs>`,
        { keywords: "页签 选项卡" },
      ),
      sample(
        "breadcrumb",
        "面包屑",
        "Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbLink, BreadcrumbPage, BreadcrumbSeparator",
        `<Breadcrumb aria-label="当前位置">
  <BreadcrumbList>
    <BreadcrumbItem><BreadcrumbLink href="/notes">笔记</BreadcrumbLink></BreadcrumbItem>
    <BreadcrumbSeparator />
    <BreadcrumbItem><BreadcrumbPage>山野手记</BreadcrumbPage></BreadcrumbItem>
  </BreadcrumbList>
</Breadcrumb>`,
        { keywords: "路径" },
      ),
      sample(
        "pagination",
        "分页",
        "Pagination, PaginationContent, PaginationItem, PaginationLink",
        `<Pagination aria-label="笔记分页">
  <PaginationContent>
    <PaginationItem><PaginationLink href="?page=1" isActive>1</PaginationLink></PaginationItem>
    <PaginationItem><PaginationLink href="?page=2">2</PaginationLink></PaginationItem>
  </PaginationContent>
</Pagination>`,
        { keywords: "页码 翻页 上一页 下一页" },
      ),
      sample(
        "navigation-menu",
        "导航菜单",
        "NavigationMenu, NavigationMenuList, NavigationMenuItem, NavigationMenuLink",
        `<NavigationMenu>
  <NavigationMenuList>
    <NavigationMenuItem><NavigationMenuLink href="/notes">笔记</NavigationMenuLink></NavigationMenuItem>
  </NavigationMenuList>
</NavigationMenu>`,
        { keywords: "入口 导航链接 站点" },
      ),
      sample(
        "menubar",
        "菜单栏",
        "Menubar, MenubarMenu, MenubarTrigger, MenubarContent, MenubarItem",
        `<Menubar>
  <MenubarMenu>
    <MenubarTrigger>文件</MenubarTrigger>
    <MenubarContent><MenubarItem>新建笔记</MenubarItem></MenubarContent>
  </MenubarMenu>
</Menubar>`,
        { keywords: "命令 顶部菜单" },
      ),
      sample(
        "sidebar",
        "侧边栏",
        "Sidebar, SidebarProvider, SidebarContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton",
        `<SidebarProvider className="min-h-0">
  <Sidebar collapsible="none">
    <SidebarContent>
      <SidebarMenu>
        <SidebarMenuItem><SidebarMenuButton isActive>我的笔记</SidebarMenuButton></SidebarMenuItem>
      </SidebarMenu>
    </SidebarContent>
  </Sidebar>
</SidebarProvider>`,
        { keywords: "侧栏" },
      ),
      sample(
        "command",
        "命令面板",
        "Command, CommandInput, CommandList, CommandItem, CommandEmpty",
        `<Command label="命令" defaultValue="新建笔记">
  <CommandInput placeholder="搜索命令" />
  <CommandList>
    <CommandEmpty>未找到命令</CommandEmpty>
    <CommandItem>新建笔记</CommandItem>
    <CommandItem>切换视图</CommandItem>
  </CommandList>
</Command>`,
        { keywords: "搜索 快捷键" },
      ),
    ],
  },
  {
    id: "entry",
    title: "数据录入",
    items: [
      sample(
        "settings-row",
        "设置项",
        "SettingsRow",
        `<SettingsRow title="自动同步" description="保存时同步笔记内容">
  {(control) => <Switch {...control} checked={enabled} onCheckedChange={setEnabled} />}
</SettingsRow>`,
        {
          directory: "",
          extra: react + '\nimport { Switch } from "design-system/components/ui/switch";',
          setup: "const [enabled, setEnabled] = useState(true);",
          keywords: "设置项 开关 表单 偏好",
        },
      ),
      sample(
        "settings-section",
        "设置分组",
        "SettingsSection",
        `<SettingsSection title="同步偏好">
  <SettingsRow title="自动同步">
    {control => <Switch {...control} defaultChecked />}
  </SettingsRow>
  <SettingsRow title="设备名称" layout="responsive">
    {control => <Input {...control} defaultValue="工作电脑" />}
  </SettingsRow>
</SettingsSection>`,
        {
          directory: "layout/",
          extra: `import { SettingsRow } from "design-system/components/settings-row";
import { Input } from "design-system/components/ui/input";
import { Switch } from "design-system/components/ui/switch";`,
          keywords: "分组设置 偏好 设置页 SettingsPage 表单 字段",
        },
      ),
      sample(
        "form",
        "编辑表单",
        "Form",
        `<Form label="修改标题" status={title === saved ? "已保存" : "有未保存的修改"}
  onSubmit={() => setSaved(title)} submitDisabled={!title.trim() || saved === title}
  onCancel={() => setTitle(saved)}>
  <label>标题<Input value={title} onChange={e => setTitle(e.target.value)} /></label>
</Form>`,
        {
          directory: "",
          keywords: "校验 保存 提交 表单操作 FormActions",
          extra: `import { useState } from "react";
import { Input } from "design-system/components/ui/input";`,
          setup: `const [saved, setSaved] = useState("项目笔记");
const [title, setTitle] = useState(saved);`,
        },
      ),
      sample("input", "输入框", "Input", '<Input aria-label="笔记标题" placeholder="输入标题" />', {
        keywords: "单行 文本",
      }),
      sample(
        "search-input",
        "搜索框",
        "SearchInput",
        `<div>
  <SearchInput label="搜索项目" value={query} onChange={setQuery} />
  <p aria-live="polite">{matches.join("、") || "没有匹配的项目"}</p>
</div>`,
        {
          directory: "",
          extra: react,
          setup: `const [query, setQuery] = useState("");
const projects = ["设计手册", "交互原型", "设计周报"];
const matches = projects.filter((name) => name.includes(query.trim()));`,
          keywords: "查找 搜索 筛选 清空",
        },
      ),
      sample(
        "segmented-control",
        "分段选择",
        "SegmentedControl",
        `<SegmentedControl
  label="阅读状态"
  size="sm"
  options={{ all: "全部", read: "已读" }}
  value={value}
  onChange={setValue}
/>`,
        {
          directory: "",
          extra: react,
          setup: 'const [value, setValue] = useState<"all" | "read">("all");',
          keywords: "单选 分段器 选项切换 紧凑 PreviewChoices",
        },
      ),
      sample(
        "inline-edit",
        "行内编辑",
        "InlineEdit",
        `<InlineEdit label="名称" value={name} onSave={setName}
  validate={next => next ? undefined : "请填写名称"} />`,
        {
          directory: "",
          keywords: "重命名 编辑 单行",
          extra: 'import { useState } from "react";',
          setup: 'const [name, setName] = useState("项目手册");',
        },
      ),
      sample("textarea", "多行文本", "Textarea", '<Textarea aria-label="摘要" placeholder="添加摘要" rows={3} />', {
        keywords: "输入框 文本域",
      }),
      sample(
        "number-input",
        "数字输入",
        "NumberInput",
        '<NumberInput label="份数" min={1} max={10} value={count} onValueChange={setCount} />',
        {
          directory: "",
          keywords: "数值 步进器 加减 数量",
          extra: 'import { useState } from "react";',
          setup: "const [count, setCount] = useState<number | null>(3);",
        },
      ),
      sample(
        "input-group",
        "组合输入框",
        "InputGroup, InputGroupAddon, InputGroupInput",
        `<InputGroup>
  <InputGroupAddon>https://</InputGroupAddon>
  <InputGroupInput aria-label="域名" placeholder="example.com" />
</InputGroup>`,
        { keywords: "前缀 后缀 搜索" },
      ),
      sample(
        "field",
        "表单字段",
        "Field, FieldLabel, FieldDescription",
        `<Field>
  <FieldLabel htmlFor="note">标题</FieldLabel>
  <Input id="note" required />
  <FieldDescription>最多 24 个字</FieldDescription>
</Field>`,
        { extra: 'import { Input } from "design-system/components/ui/input";', keywords: "错误 提示 校验" },
      ),
      sample("label", "标签", "Label", "<Label><Switch /> 置顶笔记</Label>", {
        extra: 'import { Switch } from "design-system/components/ui/switch";',
        keywords: "标注 字段",
      }),
      sample("checkbox", "复选框", "Checkbox", '<Checkbox aria-label="包含附件" defaultChecked />', {
        keywords: "多选 勾选",
      }),
      sample(
        "radio-group",
        "单选组",
        "RadioGroup, RadioGroupItem",
        `<RadioGroup defaultValue="private" aria-label="可见范围">
  <label><RadioGroupItem value="private" /> 仅自己</label>
  <label><RadioGroupItem value="team" /> 团队</label>
</RadioGroup>`,
        { keywords: "单选框" },
      ),
      switchSample(),
      sample("slider", "滑块", "Slider", '<Slider aria-label="缩放" defaultValue={[80]} max={150} step={5} />', {
        keywords: "滑动条 范围",
      }),
      sample(
        "select",
        "选择器",
        "Select, SelectTrigger, SelectValue, SelectContent, SelectItem",
        `<Select defaultValue="time">
  <SelectTrigger aria-label="排序"><SelectValue /></SelectTrigger>
  <SelectContent>
    <SelectItem value="time">最近更新</SelectItem>
    <SelectItem value="title">标题顺序</SelectItem>
  </SelectContent>
</Select>`,
        { keywords: "下拉 单选" },
      ),
      sample(
        "native-select",
        "原生选择器",
        "NativeSelect, NativeSelectOption",
        `<NativeSelect aria-label="语言">
  <NativeSelectOption value="zh">简体中文</NativeSelectOption>
  <NativeSelectOption value="en">English</NativeSelectOption>
</NativeSelect>`,
        { keywords: "下拉" },
      ),
      sample(
        "combobox",
        "可搜索选择器",
        "Combobox, ComboboxInput, ComboboxContent, ComboboxList, ComboboxItem, ComboboxEmpty",
        `<Combobox items={["笔记", "素材", "灵感"]}>
  <ComboboxInput aria-label="搜索分类" />
  <ComboboxContent>
    <ComboboxEmpty>没有匹配分类</ComboboxEmpty>
    <ComboboxList>
      {(item: string) => <ComboboxItem key={item} value={item}>{item}</ComboboxItem>}
    </ComboboxList>
  </ComboboxContent>
</Combobox>`,
        { keywords: "联想 下拉 自动补全" },
      ),
      sample(
        "input-otp",
        "验证码",
        "InputOTP, InputOTPGroup, InputOTPSlot",
        `<InputOTP aria-label="四位验证码" maxLength={4}>
  <InputOTPGroup>
    {[0, 1, 2, 3].map(i => <InputOTPSlot key={i} index={i} />)}
  </InputOTPGroup>
</InputOTP>`,
        { keywords: "口令 输入框" },
      ),
      sample(
        "multi-select",
        "多选框",
        "MultiSelect",
        `<MultiSelect label="文档标签" options={[
  { value: "design", label: "设计" },
  { value: "research", label: "调研" },
  { value: "product", label: "产品" },
]} value={tags} onChange={setTags} />`,
        {
          directory: "",
          keywords: "多项 搜索 标签",
          extra: 'import { useState } from "react";',
          setup: 'const [tags, setTags] = useState(["design"]);',
        },
      ),
      sample("calendar", "日历", "Calendar", '<Calendar mode="single" locale={zhCN} />', {
        extra: 'import { zhCN } from "react-day-picker/locale";',
        keywords: "时间 日期 选择器",
      }),
      sample(
        "date-picker",
        "日期选择",
        "DatePicker",
        '<DatePicker label="截止日期" value={date} onChange={setDate} />',
        {
          directory: "",
          keywords: "日期 日历 弹出选择",
          extra: 'import { useState } from "react";',
          setup: "const [date, setDate] = useState<Date>();",
        },
      ),
      sample(
        "time-picker",
        "时段选择",
        "TimePicker",
        `<TimePicker label="提醒时间" value={time} onChange={setTime}
  min="08:00" max="18:00" minuteStep={15} />`,
        {
          directory: "",
          keywords: "时间 时分 预约 提醒",
          extra: 'import { useState } from "react";',
          setup: 'const [time, setTime] = useState("09:00");',
        },
      ),
      sample(
        "tree-select",
        "树形选择",
        "TreeSelect",
        '<TreeSelect label="目标目录" nodes={nodes} value={folder} onChange={setFolder} />',
        {
          directory: "",
          keywords: "目录 文件夹 层级 单选",
          extra: 'import { useState } from "react";',
          setup: `const [folder, setFolder] = useState("design");
const nodes = [
  { id: "project", label: "项目资料", children: [
    { id: "design", label: "设计" },
    { id: "research", label: "调研" },
  ] },
  { id: "personal", label: "个人文档" },
];`,
        },
      ),
      sample(
        "file-upload",
        "文件上传",
        "FileUpload",
        `<div>
  <FileUpload multiple accept=".txt,.md,.png" maxSize={5 * 1024 * 1024} onFiles={setFiles} />
  <output>已选 {files.length} 个文件</output>
</div>`,
        {
          directory: "",
          keywords: "Upload Dropzone 拖拽 拖放 选择文件",
          extra: 'import { useState } from "react";',
          setup: "const [files, setFiles] = useState<File[]>([]);",
        },
      ),
    ],
  },
  {
    id: "display",
    title: "数据展示",
    items: [
      sample(
        "section",
        "内容分组",
        "Section",
        `<Section title="同步" description="设置自动同步的时间。">
  <p>每 15 分钟</p>
</Section>`,
        {
          directory: "layout/",
          keywords: "表单 分区 设置 FormSection",
        },
      ),
      sample(
        "accordion",
        "手风琴",
        "Accordion, AccordionItem, AccordionTrigger, AccordionContent",
        `<Accordion type="single" collapsible>
  <AccordionItem value="sync">
    <AccordionTrigger>如何同步？</AccordionTrigger>
    <AccordionContent>保存后会自动同步。</AccordionContent>
  </AccordionItem>
</Accordion>`,
        { keywords: "折叠面板 展开" },
      ),
      sample(
        "collapsible",
        "折叠区域",
        "Collapsible, CollapsibleTrigger, CollapsibleContent",
        `<Collapsible>
  <CollapsibleTrigger>查看详情</CollapsibleTrigger>
  <CollapsibleContent>最近编辑于今天</CollapsibleContent>
</Collapsible>`,
        { keywords: "折叠面板 展开" },
      ),
      sample("avatar", "头像", "Avatar, AvatarFallback", "<Avatar><AvatarFallback>林</AvatarFallback></Avatar>", {
        keywords: "用户 群组",
      }),
      sample(
        "descriptions",
        "属性清单",
        "Descriptions",
        `<Descriptions items={[
  { label: "所有者", value: "林夏" },
  { label: "可见范围", value: "项目成员" },
  { label: "说明", value: "记录每周设计进展。", full: true },
]} />`,
        {
          directory: "",
          keywords: "详情 属性 元数据 描述列表 键值对",
        },
      ),
      sample(
        "item",
        "列表项",
        "Item, ItemContent, ItemTitle, ItemDescription",
        `<Item variant="outline">
  <ItemContent>
    <ItemTitle>山野手记</ItemTitle>
    <ItemDescription>12 篇笔记</ItemDescription>
  </ItemContent>
</Item>`,
        { keywords: "条目" },
      ),
      sample(
        "card",
        "卡片",
        "Card, CardHeader, CardTitle, CardDescription, CardContent",
        `<Card>
  <CardHeader>
    <CardTitle>山野手记</CardTitle>
    <CardDescription>行程与灵感</CardDescription>
  </CardHeader>
  <CardContent>12 篇笔记</CardContent>
</Card>`,
        { keywords: "封面 摘要 内容卡片" },
      ),
      sample(
        "table",
        "表格",
        "Table, TableHeader, TableRow, TableHead, TableBody, TableCell",
        `<Table aria-label="分组统计">
  <TableHeader>
    <TableRow><TableHead>分组</TableHead><TableHead>篇数</TableHead></TableRow>
  </TableHeader>
  <TableBody>
    <TableRow><TableCell>行程</TableCell><TableCell>12</TableCell></TableRow>
  </TableBody>
</Table>`,
        { keywords: "行列 表头 单元格" },
      ),
      sample(
        "collection-toolbar",
        "筛选工具栏",
        "CollectionToolbar",
        `<CollectionToolbar aria-label="筛选项目"
  search={<SearchInput label="搜索项目" value={query} onChange={setQuery} />}
  actions={<Button variant="outline" onClick={() => setQuery("")}>清空</Button>}>
  <span>{query ? "筛选中" : "全部"}</span>
</CollectionToolbar>`,
        {
          directory: "collection/",
          extra: reactButton + '\nimport { SearchInput } from "design-system/components/search-input";',
          setup: 'const [query, setQuery] = useState("");',
          keywords: "FilterBar 筛选栏 工具条 搜索 过滤 列表",
        },
      ),
      sample(
        "data-table",
        "数据表格",
        "DataTable, type TableSort",
        `<DataTable label="项目" rows={ordered} rowKey={row => row.id}
  sort={sort} onSortChange={setSort}
  selection={selection} rowLabel={row => row.name}
  columns={[
    { id: "name", title: "名称", cell: row => row.name },
    { id: "count", title: "篇数", align: "end", sortable: true, cell: row => row.count },
  ]} />`,
        {
          directory: "collection/",
          extra: react + "\n" + selectionImport,
          setup:
            selectionSetup +
            `
const [sort, setSort] = useState<TableSort>({ column: "count", direction: "ascending" });
const direction = sort.direction === "ascending" ? 1 : -1;
const ordered = [...rows].sort((a, b) => (a.count - b.count) * direction);`,
          keywords: "排序 选择 数据表 批量 列 行 多选 useSelection",
        },
      ),
      sample(
        "selection-list",
        "数据列表",
        "DataList",
        `<DataList label="项目" rows={rows} rowKey={row => row.id}
  selection={selection} rowLabel={row => row.name}
  renderItem={row => <span>{row.name} · {row.count} 篇</span>} />`,
        {
          directory: "collection/",
          extra: selectionImport,
          setup: selectionSetup,
          keywords: "SelectionList 选择列表 多选 批量 列表项 行操作 useSelection",
        },
      ),
      sample(
        "tree",
        "树形目录",
        "Tree",
        '<Tree label="目标目录" nodes={nodes} value={folder} onChange={setFolder} />',
        {
          directory: "collection/",
          keywords: "目录树 树形控件 层级 文件夹",
          extra: 'import { useState } from "react";',
          setup: `const [folder, setFolder] = useState("design");
const nodes = [
  { id: "project", label: "项目资料", children: [
    { id: "design", label: "设计" },
    { id: "research", label: "调研" },
  ] },
  { id: "personal", label: "个人文档" },
];`,
        },
      ),
      sample(
        "virtual-list",
        "虚拟列表",
        "VirtualList",
        `<VirtualList label="文档记录" rows={rows} rowKey={id => id} itemHeight={44}
  renderItem={id => <div className="flex h-full items-center border-b">文档 {id}</div>} />`,
        {
          directory: "collection/",
          keywords: "长列表 大数据 滚动 虚拟化",
          setup: "const rows = Array.from({ length: 10000 }, (_, i) => i + 1);",
        },
      ),
      sample("file-preview", "文件预览", "FilePreview", "<FilePreview file={file} />", {
        directory: "",
        keywords: "文件内容 图片 文本 附件",
        setup: 'const file = new File(["整理项目文件，更新文档目录。"], "项目手册.txt", { type: "text/plain" });',
      }),
      sample(
        "chart",
        "图表",
        "ChartContainer, ChartTooltip, ChartTooltipContent",
        `<ChartContainer config={{ count: { label: "篇数", color: "var(--chart-1)" } }}>
  <BarChart data={[{ day: "周一", count: 3 }, { day: "周二", count: 5 }]}>
    <XAxis dataKey="day" />
    <ChartTooltip content={<ChartTooltipContent />} />
    <Bar dataKey="count" fill="var(--color-count)" radius={4} />
  </BarChart>
</ChartContainer>`,
        { extra: 'import { BarChart, Bar, XAxis } from "recharts";', keywords: "柱状图 数据 可视化" },
      ),
      sample(
        "carousel",
        "轮播",
        "Carousel, CarouselContent, CarouselItem, CarouselPrevious, CarouselNext",
        `<Carousel className="mx-12" aria-label="封面">
  <CarouselContent>
    <CarouselItem>松林</CarouselItem>
    <CarouselItem>日落</CarouselItem>
  </CarouselContent>
  <CarouselPrevious />
  <CarouselNext />
</Carousel>`,
        { keywords: "走马灯 幻灯片" },
      ),
      sample("markdown", "文档正文", "Markdown", '<Markdown content="**松林湖环线** · 从北岸码头出发" />', {
        directory: "",
        keywords: "文档 消息 正文 富文本",
      }),
    ],
  },
  {
    id: "feedback",
    title: "反馈",
    items: [
      sample(
        "status-bar",
        "状态栏",
        "StatusBar",
        `<StatusBar actions={<Button variant="outline" onClick={() => setCount(0)} disabled={!count}>取消选择</Button>}>
  已选 {count} 项
</StatusBar>`,
        {
          directory: "layout/",
          keywords: "底部 固定操作 批量操作 footer",
          extra: `import { useState } from "react";
import { Button } from "design-system/components/ui/button";`,
          setup: "const [count, setCount] = useState(3);",
        },
      ),
      sample(
        "alert",
        "状态提示",
        "Alert, AlertTitle, AlertDescription",
        `<Alert variant="warning">
  <AlertTitle>标题重复</AlertTitle>
  <AlertDescription>换个标题再试。</AlertDescription>
</Alert>`,
        { keywords: "成功 警告 错误 信息 通知" },
      ),
      sample("progress", "进度条", "Progress", '<Progress aria-label="导入进度" value={65} />', { keywords: "加载" }),
      sample("spinner", "加载指示器", "Spinner", '<Spinner aria-label="正在保存" />', { keywords: "等待 旋转" }),
      sample(
        "loading-overlay",
        "局部加载",
        "LoadingOverlay",
        `<LoadingOverlay loading={loading} label="正在同步">
  <div className="p-inset">最近更新的文档</div>
</LoadingOverlay>`,
        {
          directory: "",
          keywords: "遮罩 遮挡 加载内容",
          extra: 'import { useState } from "react";',
          setup: "const [loading] = useState(false);",
        },
      ),
      sample("skeleton", "骨架屏", "Skeleton", '<Skeleton className="h-5 w-40" aria-label="正在加载标题" />', {
        keywords: "占位 加载",
      }),
      sample(
        "empty",
        "空状态",
        "Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent",
        `custom ? (
  <Empty>
    <EmptyHeader>
      <EmptyTitle>还没有笔记</EmptyTitle>
      <EmptyDescription>添加一篇笔记，记录你的灵感。</EmptyDescription>
    </EmptyHeader>
    <EmptyContent>{action}</EmptyContent>
  </Empty>
) : (
  <Empty title="还没有笔记" description="添加一篇笔记，记录你的灵感。" action={action} />
)`,
        {
          extra: reactButton,
          setup: `const [custom, setCustom] = useState(false);
const action = (
  <Button onClick={() => setCustom(!custom)}>{custom ? "默认布局" : "自定义布局"}</Button>
);`,
          keywords:
            "空状态容器 EmptyState EmptyHeader EmptyMedia EmptyTitle EmptyDescription EmptyContent 空白 无结果 无匹配 缺省 错误 加载失败 操作结果 Result 成功",
        },
      ),
      sample(
        "error-boundary",
        "错误边界",
        "ErrorBoundary",
        `<ErrorBoundary resetKey={id}>
  <div>文档 {id}</div>
</ErrorBoundary>`,
        {
          directory: "",
          keywords: "异常 兜底 错误 隔离 重试",
          setup: 'const id = "A-12";',
        },
      ),
      sample(
        "sonner",
        "轻提示",
        "Toaster",
        `<>
  <Toaster />
  <button type="button" onClick={() => toast.success("笔记已保存")}>保存</button>
</>`,
        { extra: 'import { toast } from "sonner";', keywords: "消息 通知 Toast" },
      ),
    ],
  },
  {
    id: "overlays",
    title: "浮层",
    items: [
      sample(
        "dialog",
        "对话框",
        "Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription",
        `<Dialog>
  <DialogTrigger>查看详情</DialogTrigger>
  <DialogContent>
    <DialogTitle>山野手记</DialogTitle>
    <DialogDescription>共 12 篇笔记</DialogDescription>
  </DialogContent>
</Dialog>`,
        { keywords: "弹窗 模态 表单" },
      ),
      sample(
        "form-dialog",
        "表单弹窗",
        "FormDialog",
        `<>
  <Button onClick={() => setOpen(true)}>新建项目</Button>
  <FormDialog open={open} title="新建项目" onRequestClose={() => setOpen(false)}
    submitDisabled={!name.trim()} onSubmit={() => { setSaved(name); setOpen(false); }}>
    <Input aria-label="项目名称" value={name} onChange={e => setName(e.target.value)} />
  </FormDialog>
  <output>{saved}</output>
</>`,
        {
          directory: "",
          extra: reactButton + '\nimport { Input } from "design-system/components/ui/input";',
          setup:
            'const [open, setOpen] = useState(false);\nconst [name, setName] = useState("");\nconst [saved, setSaved] = useState("");',
          keywords: "弹出 对话框 编辑 新建 保存 表单",
        },
      ),
      sample(
        "confirm-dialog",
        "确认弹窗",
        "ConfirmDialog",
        `<>
  <Button onClick={() => setOpen(true)} disabled={removed}>{removed ? "已移除" : "移除项目"}</Button>
  <ConfirmDialog open={open} title="移除项目？" description="将从当前列表移除该项目。"
    destructive confirmLabel="移除" onCancel={() => setOpen(false)}
    onConfirm={() => { setRemoved(true); setOpen(false); }} />
</>`,
        {
          directory: "",
          extra: reactButton,
          setup: "const [open, setOpen] = useState(false);\nconst [removed, setRemoved] = useState(false);",
          keywords: "确认 删除 危险 操作 放弃",
        },
      ),
      sample(
        "alert-dialog",
        "确认对话框",
        "AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogCancel, AlertDialogAction",
        `<AlertDialog>
  <AlertDialogTrigger>移除</AlertDialogTrigger>
  <AlertDialogContent>
    <AlertDialogTitle>移除这篇笔记？</AlertDialogTitle>
    <AlertDialogDescription>可在回收站恢复。</AlertDialogDescription>
    <AlertDialogCancel>取消</AlertDialogCancel>
    <AlertDialogAction variant="destructive">移除</AlertDialogAction>
  </AlertDialogContent>
</AlertDialog>`,
        { keywords: "警告 删除 弹窗 二次确认" },
      ),
      sample(
        "popover",
        "气泡面板",
        "Popover, PopoverTrigger, PopoverContent",
        `<Popover>
  <PopoverTrigger>查看标签</PopoverTrigger>
  <PopoverContent>旅行 · 山野 · 摄影</PopoverContent>
</Popover>`,
        { keywords: "弹出框 浮窗" },
      ),
      sample(
        "tooltip",
        "文字提示",
        "Tooltip, TooltipProvider, TooltipTrigger, TooltipContent",
        `<TooltipProvider>
  <Tooltip>
    <TooltipTrigger>收藏</TooltipTrigger>
    <TooltipContent>保存到收藏夹</TooltipContent>
  </Tooltip>
</TooltipProvider>`,
        { keywords: "悬停 气泡 工具提示" },
      ),
      sample(
        "action-menu",
        "操作菜单",
        "ActionMenu",
        `<ActionMenu label="文档操作" actions={[
  { id: "star", label: starred ? "取消收藏" : "收藏", onSelect: () => setStarred(!starred) },
]} />`,
        {
          directory: "",
          keywords: "更多操作 菜单 行操作",
          extra: 'import { useState } from "react";',
          setup: "const [starred, setStarred] = useState(false);",
        },
      ),
      sample(
        "dropdown-menu",
        "下拉菜单",
        "DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem",
        `<DropdownMenu>
  <DropdownMenuTrigger>操作</DropdownMenuTrigger>
  <DropdownMenuContent>
    <DropdownMenuItem>复制</DropdownMenuItem>
    <DropdownMenuItem>移动</DropdownMenuItem>
  </DropdownMenuContent>
</DropdownMenu>`,
        { keywords: "下拉操作 命令 菜单项" },
      ),
      sample(
        "context-menu",
        "右键菜单",
        "ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuItem",
        `<ContextMenu>
  <ContextMenuTrigger>右键或长按</ContextMenuTrigger>
  <ContextMenuContent><ContextMenuItem>复制标题</ContextMenuItem></ContextMenuContent>
</ContextMenu>`,
        { keywords: "上下文 长按" },
      ),
      sample(
        "hover-card",
        "悬浮卡片",
        "HoverCard, HoverCardTrigger, HoverCardContent",
        `<HoverCard>
  <HoverCardTrigger asChild><button type="button">林舟</button></HoverCardTrigger>
  <HoverCardContent>山野手记的作者</HoverCardContent>
</HoverCard>`,
        { keywords: "悬停 预览" },
      ),
      sample(
        "sheet",
        "侧滑面板",
        "Sheet, SheetTrigger, SheetContent, SheetTitle, SheetDescription",
        `<Sheet>
  <SheetTrigger>打开详情</SheetTrigger>
  <SheetContent side="right">
    <SheetTitle>笔记详情</SheetTitle>
    <SheetDescription>山野手记 · 共 12 篇</SheetDescription>
  </SheetContent>
</Sheet>`,
        { keywords: "侧边 抽屉 弹窗" },
      ),
      sample(
        "drawer",
        "底部抽屉",
        "Drawer, DrawerTrigger, DrawerContent, DrawerTitle, DrawerDescription",
        `<Drawer>
  <DrawerTrigger>打开分享面板</DrawerTrigger>
  <DrawerContent>
    <DrawerTitle>分享笔记</DrawerTitle>
    <DrawerDescription>选择分享方式</DrawerDescription>
  </DrawerContent>
</Drawer>`,
        { keywords: "移动 面板 弹窗" },
      ),
    ],
  },
];

export type Sample = (typeof catalog)[number]["items"][number];
export const groups: { id: string; title: string; items: Sample[] }[] = catalog;
