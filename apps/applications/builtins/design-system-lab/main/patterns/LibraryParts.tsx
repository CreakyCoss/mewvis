import type { ComponentProps, ReactNode, Ref } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CloudOff,
  CodeXml,
  Folder,
  FolderOpen,
  Layers,
  Lightbulb,
  LockKeyhole,
  MessageSquareText,
  NotebookText,
  Plus,
  SearchX,
  Star,
  UserRound,
  Users,
} from "lucide-react";
import { CollectionToolbar } from "design-system/components/collection/collection-toolbar";
import type { PageHeaderProps } from "design-system/components/page-header";
import { SearchInput } from "design-system/components/search-input";
import { SegmentedControl } from "design-system/components/segmented-control";
import { Button } from "design-system/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "design-system/components/ui/dropdown-menu";
import { Empty } from "design-system/components/ui/empty";
import { Skeleton } from "design-system/components/ui/skeleton";
import { cn } from "design-system/lib/utils";
import { scopes, sortLabels, spaces, type Filters, type Library, type Sort } from "./libraries";

const covers = {
  design: { Icon: Layers, tone: "text-primary bg-primary-subtle" },
  interview: { Icon: MessageSquareText, tone: "text-success bg-success-subtle" },
  idea: { Icon: Lightbulb, tone: "text-warning bg-warning-subtle" },
  code: { Icon: CodeXml, tone: "text-info bg-info-subtle" },
  reading: { Icon: BookOpen, tone: "text-error bg-error-subtle" },
  reports: { Icon: NotebookText, tone: "text-primary bg-accent" },
  folder: { Icon: Folder, tone: "text-muted-foreground bg-muted" },
};

export function Cover({ item }: { item: Library }) {
  const { Icon, tone } = covers[item.cover];
  return (
    <span
      aria-hidden
      className={cn("library-cover grid size-control shrink-0 place-items-center rounded-control", tone)}
    >
      <Icon className="size-icon" />
    </span>
  );
}

export function ScopeLabel({ item }: { item: Library }) {
  const Icon = item.scope === "team" ? Users : UserRound;
  return (
    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
      <Icon aria-hidden className="size-icon-sm" />
      {spaces[item.scope]}
    </span>
  );
}

export function RowTitle({ item, meta, ...props }: { item: Library; meta?: ReactNode } & ComponentProps<"button">) {
  return (
    <button
      type="button"
      title={item.name}
      {...props}
      className="app-control-focus app-touch-target flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-control text-left text-label hover:text-primary"
    >
      <Cover item={item} />
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="truncate font-medium">{item.name}</span>
        {meta && <span className="truncate text-caption text-muted-foreground">{meta}</span>}
      </span>
    </button>
  );
}

export function Favorite({ item, onClick }: { item: Library; onClick: () => void }) {
  return (
    <Button
      size="icon-sm"
      variant="ghost"
      aria-pressed={item.favorite}
      aria-label={"收藏" + item.name}
      title={item.favorite ? "取消收藏" : "加入收藏"}
      onClick={onClick}
      className={item.favorite ? "text-warning" : "text-muted-foreground"}
    >
      <Star aria-hidden className={item.favorite ? "fill-current" : ""} />
    </Button>
  );
}

export function libraryHeader({
  items,
  onCreate,
  disabled = false,
  createRef,
}: {
  items: Library[];
  onCreate: ComponentProps<"button">["onClick"];
  disabled?: boolean;
  createRef?: Ref<HTMLButtonElement>;
}): PageHeaderProps {
  return {
    title: "知识库管理",
    variant: "plain",
    description: !disabled && (
      <>
        共 {items.length} 个知识库 · {items.reduce((sum, row) => sum + row.documents, 0)} 篇文档
      </>
    ),
    actions: items.length > 0 && (
      <Button ref={createRef} disabled={disabled} onClick={onCreate} aria-label="新建知识库">
        <Plus aria-hidden />
        新建<span className="-ml-1.5 @max-sm/page-header:hidden">知识库</span>
      </Button>
    ),
  };
}

type FiltersProps = { value: Filters; onChange: (filters: Filters) => void };

export function ScopePicker({ value, onChange }: FiltersProps) {
  return (
    <SegmentedControl
      label="知识库范围"
      options={scopes}
      value={value.scope}
      onChange={(scope) => onChange({ ...value, scope })}
    />
  );
}

export function LibrarySearch({ value, onChange }: FiltersProps) {
  return (
    <SearchInput
      label="搜索知识库"
      placeholder="搜索名称或说明"
      value={value.query}
      onChange={(query) => onChange({ ...value, query })}
    />
  );
}

export function LibraryToolbar({ value, onChange }: FiltersProps) {
  return (
    <CollectionToolbar aria-label="筛选知识库" search={<LibrarySearch value={value} onChange={onChange} />}>
      <LibraryFilters value={value} onChange={onChange} />
    </CollectionToolbar>
  );
}

export function LibraryFilters({ value, onChange }: FiltersProps) {
  return (
    <>
      <ScopePicker value={value} onChange={onChange} />
      <Button
        variant="ghost"
        size="icon"
        aria-pressed={value.favorites}
        aria-label="只看收藏"
        title="只看收藏"
        className="size-control text-muted-foreground aria-pressed:bg-primary-subtle aria-pressed:text-primary"
        onClick={() => onChange({ ...value, favorites: !value.favorites })}
      >
        <Star aria-hidden className={value.favorites ? "fill-current" : ""} />
      </Button>
    </>
  );
}

export function ListSort({ sort, onChange }: { sort: Sort; onChange: (next: Sort) => void }) {
  const Direction = sort.direction === "ascending" ? ArrowUp : ArrowDown;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={"列表排序，" + sortLabels[sort.column] + (sort.direction === "ascending" ? "升序" : "降序")}
          className="-mr-2 gap-1 px-2 text-caption text-foreground"
        >
          {sortLabels[sort.column]}
          <Direction aria-hidden className="size-icon-sm" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        <DropdownMenuLabel>排序方式</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={sort.column}
          onValueChange={(column) =>
            onChange({ column: column as Sort["column"], direction: column === "name" ? "ascending" : "descending" })
          }
        >
          {Object.entries(sortLabels).map(([key, label]) => (
            <DropdownMenuRadioItem key={key} value={key}>
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={sort.direction}
          onValueChange={(direction) => onChange({ ...sort, direction: direction as Sort["direction"] })}
        >
          <DropdownMenuRadioItem value="ascending">升序</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="descending">降序</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const states = {
  empty: {
    icon: FolderOpen,
    title: "还没有知识库",
    description: "创建一个知识库，把相关文档放在一起。",
    action: "新建知识库",
  },
  filtered: {
    icon: SearchX,
    title: "没有匹配的知识库",
    description: "试试其他关键词，或清除当前筛选条件。",
    action: "清除筛选",
  },
  error: { icon: CloudOff, title: "暂时无法加载", description: "请检查网络连接后重试。", action: "重新加载" },
  denied: {
    icon: LockKeyhole,
    title: "没有访问权限",
    description: "请联系空间管理员开通知识库访问权限。",
    action: "重新检查权限",
  },
};

export function LibraryState({
  kind,
  onAction,
  actionRef,
}: {
  kind: keyof typeof states;
  onAction: () => void;
  actionRef?: Ref<HTMLButtonElement>;
}) {
  const { icon: Icon, title, description, action } = states[kind];
  return (
    <Empty
      title={title}
      description={description}
      role={kind === "error" ? "alert" : "status"}
      icon={<Icon />}
      action={
        <Button ref={actionRef} variant={kind === "empty" ? "default" : "outline"} onClick={onAction}>
          {action}
        </Button>
      }
    />
  );
}

export function LibrarySkeleton() {
  return (
    <div role="status" aria-label="正在加载知识库" className="divide-y px-4">
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="flex min-h-14 items-center gap-group py-2">
          <Skeleton className="size-control rounded-control" />
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="ml-auto h-4 w-1/6" />
        </div>
      ))}
    </div>
  );
}
