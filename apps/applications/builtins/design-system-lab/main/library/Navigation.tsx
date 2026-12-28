import { Fragment, useState } from "react";
import { Archive, BookOpen, ChevronLeft, ChevronRight, Search, Star } from "lucide-react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "design-system/components/ui/breadcrumb";
import { Button } from "design-system/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "design-system/components/ui/dialog";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "design-system/components/ui/command";
import { Menubar, MenubarMenu, MenubarTrigger, MenubarContent, MenubarItem } from "design-system/components/ui/menubar";
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from "design-system/components/ui/navigation-menu";
import { Pagination, PaginationContent, PaginationItem, PaginationLink } from "design-system/components/ui/pagination";
import {
  Sidebar,
  SidebarContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "design-system/components/ui/sidebar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "design-system/components/ui/tabs";

function Path() {
  const steps = ["笔记", "行程", "松林"];
  const [current, setCurrent] = useState(2);
  return (
    <Breadcrumb aria-label="示例路径">
      <BreadcrumbList>
        {steps.slice(0, current + 1).map((label, i) => (
          <Fragment key={label}>
            {i !== 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem>
              {i === current ? (
                <BreadcrumbPage>{label}</BreadcrumbPage>
              ) : (
                <BreadcrumbLink asChild>
                  <button type="button" onClick={() => setCurrent(i)}>
                    {label}
                  </button>
                </BreadcrumbLink>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

function Pages() {
  const [active, setActive] = useState(1);
  return (
    <Pagination aria-label="笔记分页">
      <PaginationContent>
        {[active - 1, 1, 2, 3, active + 1].map((n, i) => {
          const back = i === 0;
          const next = i === 4;
          const outside = n < 1 || n > 3;
          return (
            <PaginationItem key={i}>
              <PaginationLink
                aria-label={back ? "上一页" : next ? "下一页" : "第 " + n + " 页"}
                aria-disabled={outside}
                className="aria-disabled:pointer-events-none aria-disabled:opacity-40"
                href={outside ? undefined : "#page-" + n}
                isActive={!back && !next && n === active}
                onClick={(event) => {
                  event.preventDefault();
                  if (!outside) setActive(n);
                }}
              >
                {back ? <ChevronLeft /> : next ? <ChevronRight /> : n}
              </PaginationLink>
            </PaginationItem>
          );
        })}
      </PaginationContent>
    </Pagination>
  );
}

function Links() {
  const [active, setActive] = useState("概览");
  return (
    <NavigationMenu aria-label="知识库导航">
      <NavigationMenuList className="flex-wrap">
        {["概览", "文档", "成员"].map((name) => (
          <NavigationMenuItem key={name}>
            <NavigationMenuLink asChild active={active === name}>
              <button
                type="button"
                className="data-active:bg-primary-subtle data-active:text-primary"
                onClick={() => setActive(name)}
              >
                {name}
              </button>
            </NavigationMenuLink>
          </NavigationMenuItem>
        ))}
      </NavigationMenuList>
    </NavigationMenu>
  );
}

function Menu() {
  const [action, setAction] = useState("选择菜单中的操作");
  return (
    <div className="grid justify-items-center gap-3">
      <Menubar aria-label="笔记操作">
        {Object.entries({
          文件: ["新建笔记", "另存为"],
          编辑: ["复制文本", "选择全部"],
          视图: ["放大视图", "缩小视图"],
        }).map(([name, items]) => (
          <MenubarMenu key={name}>
            <MenubarTrigger>{name}</MenubarTrigger>
            <MenubarContent>
              {items.map((item) => (
                <MenubarItem key={item} onSelect={() => setAction("已选择「" + item + "」")}>
                  {item}
                </MenubarItem>
              ))}
            </MenubarContent>
          </MenubarMenu>
        ))}
      </Menubar>
      <output className="text-caption text-muted-foreground">{action}</output>
    </div>
  );
}

function SideNavigation() {
  const pages = [
    ["所有笔记", BookOpen],
    ["已收藏", Star],
    ["归档", Archive],
  ] as const;
  const [active, setActive] = useState("所有笔记");
  return (
    <SidebarProvider className="min-h-0 max-w-64" keyboardShortcut={false}>
      <Sidebar collapsible="none" className="w-full rounded-control border p-2">
        <SidebarContent>
          <SidebarMenu>
            {pages.map(([title, Icon]) => (
              <SidebarMenuItem key={title}>
                <SidebarMenuButton
                  isActive={active === title}
                  aria-pressed={active === title}
                  onClick={() => setActive(title)}
                >
                  <Icon aria-hidden />
                  {title}
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarContent>
      </Sidebar>
    </SidebarProvider>
  );
}

function Commands() {
  const [choice, setChoice] = useState("");
  const [open, setOpen] = useState(false);
  return (
    <div className="grid justify-items-center gap-3">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="outline">
            <Search aria-hidden />
            查找命令
          </Button>
        </DialogTrigger>
        <DialogContent className="gap-2 p-3">
          <DialogTitle className="px-2 pt-2 pb-3">命令面板</DialogTitle>
          <DialogDescription className="sr-only">方向键选择，回车确认</DialogDescription>
          <Command label="搜索命令" className="h-auto">
            <CommandInput placeholder="输入命令名称" />
            <CommandList>
              <CommandEmpty>没有匹配命令</CommandEmpty>
              {["新建文档", "查找笔记", "切换工作区"].map((item) => (
                <CommandItem
                  key={item}
                  value={item}
                  onSelect={() => {
                    setChoice(item);
                    setOpen(false);
                  }}
                >
                  {item}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
      <output className="text-caption text-muted-foreground">
        {choice ? "已选择「" + choice + "」" : "方向键选择，回车确认"}
      </output>
    </div>
  );
}

export const navigationSamples = {
  tabs: (
    <Tabs defaultValue="recent" className="items-center">
      <TabsList aria-label="笔记分类">
        <TabsTrigger value="recent">最近</TabsTrigger>
        <TabsTrigger value="pinned">收藏</TabsTrigger>
      </TabsList>
      <TabsContent value="recent" className="text-label text-muted-foreground">
        12 篇最近浏览
      </TabsContent>
      <TabsContent value="pinned" className="text-label text-muted-foreground">
        3 篇已收藏
      </TabsContent>
    </Tabs>
  ),
  breadcrumb: <Path />,
  pagination: <Pages />,
  "navigation-menu": <Links />,
  menubar: <Menu />,
  sidebar: <SideNavigation />,
  command: <Commands />,
};
