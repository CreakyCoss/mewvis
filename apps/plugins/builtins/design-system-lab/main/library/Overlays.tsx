import { useState } from "react";
import { ChevronDown, Info, MousePointer2, PanelRight, Share2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "design-system/components/ui/alert-dialog";
import { Button } from "design-system/components/ui/button";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuTrigger,
} from "design-system/components/ui/context-menu";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "design-system/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "design-system/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "design-system/components/ui/dropdown-menu";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "design-system/components/ui/hover-card";
import { Popover, PopoverContent, PopoverTrigger } from "design-system/components/ui/popover";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "design-system/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "design-system/components/ui/tooltip";

function Confirm() {
  const [removed, setRemoved] = useState(false);
  if (removed)
    return (
      <div className="flex flex-wrap items-center gap-2 text-label">
        <span role="status">示例已移除</span>
        <Button variant="outline" size="sm" onClick={() => setRemoved(false)}>
          撤销移除
        </Button>
      </div>
    );
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="destructive">移除示例</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>移除这篇笔记？</AlertDialogTitle>
          <AlertDialogDescription>只会移除当前示例中的笔记，可以撤销。</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => setRemoved(true)}>
            确认移除
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function SortMenu() {
  const [sort, setSort] = useState("最近编辑");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">
          {sort}
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuRadioGroup value={sort} onValueChange={setSort}>
          {["最近编辑", "创建时间", "名称排序"].map((item) => (
            <DropdownMenuRadioItem key={item} value={item}>
              {item}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Context() {
  const [pinned, setPinned] = useState(false);
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <button
          type="button"
          className="app-control-focus flex w-full items-center justify-center gap-1.5 rounded-control border border-dashed bg-card px-2 py-5 text-label"
          onKeyDown={(event) => {
            if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
            event.preventDefault();
            const target = event.currentTarget;
            const rect = target.getBoundingClientRect();
            target.dispatchEvent(
              new MouseEvent("contextmenu", {
                bubbles: true,
                cancelable: true,
                clientX: rect.left + 12,
                clientY: rect.bottom,
              }),
            );
          }}
        >
          <MousePointer2 className="size-icon" aria-hidden />
          {pinned ? "已置顶 · 再次打开可取消" : "右键单击或长按"}
        </button>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuCheckboxItem checked={pinned} onCheckedChange={setPinned}>
          置顶笔记
        </ContextMenuCheckboxItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

function Author() {
  const [open, setOpen] = useState(false);
  return (
    <HoverCard open={open} onOpenChange={setOpen} openDelay={200}>
      <HoverCardTrigger asChild>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="app-touch-target app-control-focus text-label font-medium text-primary underline underline-offset-4"
        >
          @林舟
        </button>
      </HoverCardTrigger>
      <HoverCardContent className="max-w-[85vw]">
        <strong>林舟</strong>
        <p className="text-muted-foreground">山野手记的作者，已发布 12 篇笔记。</p>
      </HoverCardContent>
    </HoverCard>
  );
}

function Tip() {
  const [open, setOpen] = useState(false);
  return (
    <TooltipProvider>
      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipTrigger asChild>
          <Button variant="outline" onClick={() => setOpen(true)}>
            <Info aria-hidden />
            同步说明
          </Button>
        </TooltipTrigger>
        <TooltipContent>保存后会自动同步到其他窗口</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export const overlays = {
  dialog: (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">查看详情</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>山野手记</DialogTitle>
          <DialogDescription>共 12 篇笔记，上次编辑于今天。</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button>知道了</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
  "alert-dialog": <Confirm />,
  popover: (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline">查看标签</Button>
      </PopoverTrigger>
      <PopoverContent className="w-fit max-w-[85vw]" aria-label="标签">
        旅行 · 山野 · 摄影
      </PopoverContent>
    </Popover>
  ),
  tooltip: <Tip />,
  "dropdown-menu": <SortMenu />,
  "context-menu": <Context />,
  "hover-card": <Author />,
  sheet: (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">
          <PanelRight aria-hidden />
          打开侧栏
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="pt-8">
        <SheetHeader>
          <SheetTitle>文档详情</SheetTitle>
          <SheetDescription>山野手记 · 松林湖环线</SheetDescription>
        </SheetHeader>
        <dl className="grid grid-cols-2 gap-3 px-inset text-label">
          <dt>作者</dt>
          <dd>林舟</dd>
          <dt>阅读时间</dt>
          <dd>5 分钟</dd>
        </dl>
        <SheetFooter>
          <SheetClose asChild>
            <Button variant="outline">返回</Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  ),
  drawer: (
    <Drawer>
      <DrawerTrigger asChild>
        <Button variant="outline">
          <Share2 aria-hidden />
          分享笔记
        </Button>
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>分享预览</DrawerTitle>
          <DrawerDescription>《松林湖环线》 · 林舟 · 5 分钟阅读</DrawerDescription>
        </DrawerHeader>
        <DrawerFooter>
          <DrawerClose asChild>
            <Button variant="outline">收起预览</Button>
          </DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  ),
};
