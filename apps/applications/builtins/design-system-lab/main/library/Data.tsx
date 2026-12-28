import { useState } from "react";
import { ArrowDownUp, BookOpen, Star } from "lucide-react";
import { ChartPreview } from "design-system/preview/chart";
import { Avatar, AvatarFallback, AvatarGroup, AvatarGroupCount } from "design-system/components/ui/avatar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "design-system/components/ui/card";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "design-system/components/ui/carousel";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "design-system/components/ui/item";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "design-system/components/ui/table";
import { Toggle } from "design-system/components/ui/toggle";
import { CoverArt, coverNames } from "design-system/preview";

function Groups() {
  const [asc, setAsc] = useState(false);
  const rows = [
    ["行程", 12],
    ["摄影", 8],
    ["装备", 5],
  ] as const;
  return (
    <Table aria-label="分组笔记数量">
      <TableHeader>
        <TableRow>
          <TableHead>分组</TableHead>
          <TableHead className="text-right" aria-sort={asc ? "ascending" : "descending"}>
            <button
              type="button"
              onClick={() => setAsc(!asc)}
              className="app-control-focus app-touch-target inline-flex items-center gap-1"
            >
              篇数 <ArrowDownUp aria-hidden className="size-icon-sm" />
            </button>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {(asc ? [...rows].reverse() : rows).map(([label, count]) => (
          <TableRow key={label}>
            <TableCell>{label}</TableCell>
            <TableCell className="text-right tabular-nums">{count}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export const dataSamples = {
  avatar: (
    <AvatarGroup aria-label="协作者">
      <Avatar size="lg">
        <AvatarFallback className="bg-primary-subtle text-primary">林</AvatarFallback>
      </Avatar>
      <Avatar size="lg">
        <AvatarFallback className="bg-success-subtle text-success">程</AvatarFallback>
      </Avatar>
      <Avatar size="lg">
        <AvatarFallback className="bg-warning-subtle text-warning">何</AvatarFallback>
      </Avatar>
      <AvatarGroupCount>+2</AvatarGroupCount>
    </AvatarGroup>
  ),
  item: (
    <Item variant="outline" className="w-full gap-2 bg-card p-3">
      <ItemMedia>
        <BookOpen aria-hidden className="size-icon-lg text-primary" />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>山野手记</ItemTitle>
        <ItemDescription>12 篇笔记</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Toggle
          size="sm"
          aria-label="标记山野手记"
          className="data-[state=on]:text-primary data-[state=on]:[&_svg]:fill-current"
        >
          <Star aria-hidden />
        </Toggle>
      </ItemActions>
    </Item>
  ),
  card: (
    <Card size="sm" className="w-full gap-3">
      <CardHeader>
        <CardTitle>湖畔手记</CardTitle>
        <CardDescription>日落前，沿着湖的西岸走。</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="h-24 overflow-hidden rounded-control">
          <CoverArt cover="sunset" />
        </div>
      </CardContent>
    </Card>
  ),
  table: <Groups />,
  chart: <ChartPreview />,
  carousel: (
    <div className="w-full px-12">
      <Carousel aria-label="笔记封面">
        <CarouselContent>
          {(["pine", "sunset", "camp"] as const).map((cover) => (
            <CarouselItem key={cover} aria-label={coverNames[cover]}>
              <div className="aspect-[3/2] overflow-hidden rounded-control">
                <CoverArt cover={cover} />
              </div>
              <div className="mt-2 text-center text-caption text-muted-foreground">{coverNames[cover]}</div>
            </CarouselItem>
          ))}
        </CarouselContent>
        <CarouselPrevious aria-label="上一张" />
        <CarouselNext aria-label="下一张" />
      </Carousel>
    </div>
  ),
};
