import type { Study } from "../compositions/catalog";

// Keep the copied examples small and independent of the lab's interactive data.
function sample<const Id extends string>(
  id: Id,
  title: string,
  symbols: string,
  jsx: string,
  options: { extra?: string; keywords?: string; workbench?: boolean } = {},
) {
  const name = symbols.split(", ")[0] ?? id;
  const path = (options.workbench ? "" : "ui/") + id;
  const imports = "import { " + symbols + ' } from "design-system/components/' + path + '";';
  const code = [
    options.extra,
    imports,
    "\nexport function Example() {",
    "  return (",
    ...jsx.split("\n").map((line) => "    " + line),
    "  );",
    "}",
  ]
    .filter(Boolean)
    .join("\n");
  return { id, path, title, name, code, keywords: options.keywords ?? "" };
}

export const groups = [
  {
    title: "通用",
    items: [
      sample("button", "按钮", "Button", '<Button type="button" variant="outline">保存草稿</Button>', {
        keywords: "主操作 图标 禁用 加载 焦点",
      }),
      sample(
        "button-group",
        "按钮组",
        "ButtonGroup, ButtonGroupSeparator",
        `<ButtonGroup aria-label="文档操作">
  <Button variant="outline">保存</Button>
  <ButtonGroupSeparator />
  <Button variant="outline">导出</Button>
</ButtonGroup>`,
        { extra: 'import { Button } from "design-system/components/ui/button";' },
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
    ],
  },
  {
    title: "表单",
    items: [
      sample("input", "输入框", "Input", '<Input aria-label="笔记标题" placeholder="输入标题" />', {
        keywords: "单行 文本",
      }),
      sample("textarea", "多行文本", "Textarea", '<Textarea aria-label="摘要" placeholder="添加摘要" rows={3} />', {
        keywords: "输入框 文本域",
      }),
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
      sample("switch", "开关", "Switch", '<Switch aria-label="自动保存" defaultChecked />'),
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
      sample("calendar", "日历", "Calendar", '<Calendar mode="single" locale={zhCN} />', {
        extra: 'import { zhCN } from "react-day-picker/locale";',
        keywords: "时间 日期 选择器",
      }),
    ],
  },
  {
    title: "导航",
    items: [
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
    title: "数据展示",
    items: [
      sample("avatar", "头像", "Avatar, AvatarFallback", "<Avatar><AvatarFallback>林</AvatarFallback></Avatar>", {
        keywords: "用户 群组",
      }),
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
      ),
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
    ],
  },
  {
    title: "反馈",
    items: [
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
      sample("skeleton", "骨架屏", "Skeleton", '<Skeleton className="h-5 w-40" aria-label="正在加载标题" />', {
        keywords: "占位 加载",
      }),
      sample(
        "empty",
        "空状态",
        "Empty, EmptyHeader, EmptyTitle, EmptyDescription",
        `<Empty>
  <EmptyHeader>
    <EmptyTitle>还没有笔记</EmptyTitle>
    <EmptyDescription>新建第一篇笔记，记录你的灵感。</EmptyDescription>
  </EmptyHeader>
</Empty>`,
        { keywords: "缺省 无结果" },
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
  {
    title: "布局",
    items: [
      sample("separator", "分割线", "Separator", '<Separator orientation="horizontal" />', { keywords: "分隔线" }),
      sample(
        "aspect-ratio",
        "宽高比",
        "AspectRatio",
        '<AspectRatio ratio={16 / 9} className="grid place-items-center bg-muted">16 ∶ 9</AspectRatio>',
        { keywords: "比例 图片" },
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
        { keywords: "可调整 分栏 拖动 拉伸" },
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
    title: "工作台",
    items: [
      sample("page-header", "页头", "PageHeader", '<PageHeader title="知识库" description="管理笔记与文档" />', {
        workbench: true,
        keywords: "页面标题 头部",
      }),
      sample("markdown", "文档正文", "Markdown", '<Markdown content="**松林湖环线** · 从北岸码头出发" />', {
        workbench: true,
        keywords: "文档 消息 正文 富文本",
      }),
      sample(
        "appearance-scope",
        "局部外观",
        "AppearanceScope",
        `<AppearanceScope appearance={resolveAppearance(defaultAppearance, "dark")}>
  <div className="bg-background p-inset text-foreground">深色示例</div>
</AppearanceScope>`,
        {
          workbench: true,
          extra: 'import { defaultAppearance, resolveAppearance } from "design-system/lib/appearance";',
          keywords: "明暗 主题 容器",
        },
      ),
    ],
  },
];

export type Sample = (typeof groups)[number]["items"][number];
export const samples = groups.flatMap<Sample>((group) => group.items);
export type GalleryItem = Sample | Study;
export type GalleryGroup = { title: string; items: GalleryItem[] };

const normalize = (value: string) => value.toLowerCase().replace(/[\s_-]/g, "");

export function filterSamples(groupTitle: string, query: string, catalog: GalleryGroup[] = groups) {
  const words = query.trim().split(/\s+/).map(normalize);
  return catalog
    .filter((group) => !groupTitle || group.title === groupTitle)
    .map(({ title, items }) => ({
      title,
      items: items.filter((item) => {
        const keywords = "path" in item ? "design-system/components/" + item.path + " " + item.keywords : item.hint;
        const text = normalize([title, item.title, item.name, keywords].join(" "));
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter((group) => group.items.length);
}
