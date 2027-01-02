import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { SegmentedControl } from "design-system/components/segmented-control";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "design-system/components/ui/accordion";
import { AspectRatio } from "design-system/components/ui/aspect-ratio";
import { Button } from "design-system/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "design-system/components/ui/collapsible";
import { DirectionProvider, useDirection } from "design-system/components/ui/direction";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "design-system/components/ui/resizable";
import { ScrollArea } from "design-system/components/ui/scroll-area";
import { Separator } from "design-system/components/ui/separator";
import { CoverArt } from "design-system/preview";

function Order() {
  const dir = useDirection();
  return (
    <div className="flex w-full gap-2" dir={dir}>
      {[1, 2, 3].map((n) => (
        <div key={n} className="flex-1 rounded-tag border bg-card py-2 text-center text-label">
          {n}
        </div>
      ))}
    </div>
  );
}

function Direction() {
  const [dir, setDir] = useState<"ltr" | "rtl">("ltr");
  return (
    <div className="grid w-full gap-3">
      <SegmentedControl
        size="sm"
        label="排列方向"
        options={{ ltr: "从左到右", rtl: "从右到左" }}
        value={dir}
        onChange={setDir}
      />
      <DirectionProvider dir={dir}>
        <Order />
      </DirectionProvider>
    </div>
  );
}

function Frame() {
  const ratios = { "16:9": 16 / 9, "4:3": 4 / 3, "1:1": 1 };
  const [ratio, setRatio] = useState<keyof typeof ratios>("16:9");
  return (
    <div className="grid w-full max-w-60 gap-3">
      <SegmentedControl
        size="sm"
        label="封面比例"
        options={{ "16:9": "16:9", "4:3": "4:3", "1:1": "1:1" }}
        value={ratio}
        onChange={setRatio}
      />
      <AspectRatio ratio={ratios[ratio]} className="overflow-hidden rounded-control">
        <CoverArt cover="pine" />
      </AspectRatio>
    </div>
  );
}

export const layout = {
  separator: (
    <div className="grid w-full gap-3 text-label">
      <span>山野手记</span>
      <Separator />
      <div className="flex h-5 items-center gap-3 text-muted-foreground">
        <span>松林</span>
        <Separator orientation="vertical" />
        <span>落日</span>
      </div>
    </div>
  ),
  "aspect-ratio": <Frame />,
  accordion: (
    <Accordion type="single" collapsible className="w-full">
      <AccordionItem value="save">
        <AccordionTrigger>如何保存？</AccordionTrigger>
        <AccordionContent>按下保存按钮，当前草稿就会更新。</AccordionContent>
      </AccordionItem>
      <AccordionItem value="share">
        <AccordionTrigger>如何分享？</AccordionTrigger>
        <AccordionContent>在笔记菜单中选择分享，再选择可见范围。</AccordionContent>
      </AccordionItem>
    </Accordion>
  ),
  collapsible: (
    <Collapsible className="grid w-full gap-2">
      <CollapsibleTrigger asChild>
        <Button className="group justify-between" variant="outline">
          附件 · 2<ChevronDown className="group-data-[state=open]:rotate-180" aria-hidden />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="px-2 text-label leading-7 text-muted-foreground">
        <p>路线地图.pdf</p>
        <p>装备清单.md</p>
      </CollapsibleContent>
    </Collapsible>
  ),
  "scroll-area": (
    <ScrollArea className="h-36 w-full rounded-control border bg-card">
      <ol className="divide-y px-3 text-label" aria-label="路线列表">
        {["松林小径", "湖畔营地", "日落机位", "观景栈道", "山谷驿站", "林间小溪", "北岸码头", "环湖绿道"].map(
          (name) => (
            <li className="py-2" key={name}>
              {name}
            </li>
          ),
        )}
      </ol>
    </ScrollArea>
  ),
  resizable: (
    <div className="h-36 w-full">
      <ResizablePanelGroup orientation="horizontal" className="rounded-control border text-label">
        <ResizablePanel minSize="25%" defaultSize="38%" className="grid place-items-center bg-muted">
          目录
        </ResizablePanel>
        <ResizableHandle withHandle aria-label="调整分栏宽度" />
        <ResizablePanel minSize="25%" className="grid place-items-center bg-card">
          正文
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  ),
  direction: <Direction />,
};
