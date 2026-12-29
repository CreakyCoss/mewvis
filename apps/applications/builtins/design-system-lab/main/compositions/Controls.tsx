import { useId, useRef } from "react";
import { Check, CloudOff, FolderOpen, Search, SearchX, SlidersHorizontal, X } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "design-system/components/ui/dropdown-menu";
import { Input } from "design-system/components/ui/input";
import { Spinner } from "design-system/components/ui/spinner";
import { Switch } from "design-system/components/ui/switch";
import { cn } from "design-system/lib/utils";

// Design studies stay within the lab until the interaction contracts are settled.
export function SearchInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  function clear() {
    onChange("");
    input.current?.focus({ preventScroll: true });
  }
  return (
    <div className="proposal-search">
      <Search aria-hidden className="pointer-events-none absolute left-3 size-icon text-muted-foreground" />
      <Input
        ref={input}
        role="searchbox"
        aria-label="搜索知识库"
        placeholder="搜索知识库"
        autoComplete="off"
        value={value}
        className="bg-card pr-11 pl-9"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value && !event.nativeEvent.isComposing) {
            event.preventDefault();
            clear();
          }
        }}
      />
      {value && (
        <button
          type="button"
          aria-label="清空搜索"
          className="app-control-focus absolute right-0 grid h-full w-10 cursor-pointer place-items-center rounded-control text-muted-foreground hover:text-foreground"
          onClick={clear}
        >
          <X aria-hidden className="size-icon" />
        </button>
      )}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="proposal-segments">
      {(Object.keys(options) as T[]).map((key) => (
        <label key={key}>
          <input className="sr-only" type="radio" name={name} checked={value === key} onChange={() => onChange(key)} />
          {options[key]}
        </label>
      ))}
    </div>
  );
}

export const scopes = { all: "全部", personal: "个人", team: "团队" };
export type Scope = keyof typeof scopes;
export const initialFilters = { query: "", scope: "all" as Scope, favorites: false, alphabetical: false };
export type Filters = typeof initialFilters;

export function FilterBar({ value, onChange }: { value: Filters; onChange: (filters: Filters) => void }) {
  const update = (patch: Partial<Filters>) => onChange({ ...value, ...patch });
  const count = Number(value.favorites) + Number(value.alphabetical);
  return (
    <div className="proposal-filter" role="group" aria-label="筛选知识库">
      <SearchInput value={value.query} onChange={(query) => update({ query })} />
      <SegmentedControl
        label="知识库范围"
        options={scopes}
        value={value.scope}
        onChange={(scope) => update({ scope })}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            aria-label={count ? "筛选与排序，已修改 " + count + " 项" : "筛选与排序"}
            className={cn("proposal-filter-trigger", count && "border-primary-border bg-primary-subtle text-primary")}
          >
            <SlidersHorizontal aria-hidden />
            <span>筛选</span>
            {count > 0 && <span className="tabular-nums">{count}</span>}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuCheckboxItem checked={value.favorites} onCheckedChange={(favorites) => update({ favorites })}>
            只看收藏
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>排序方式</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={value.alphabetical ? "name" : "updated"}
            onValueChange={(order) => update({ alphabetical: order === "name" })}
          >
            <DropdownMenuRadioItem value="updated">最近更新</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="name">按名称</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

const emptyKinds = {
  first: {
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
};

export function EmptyState({
  kind,
  onAction,
  compact = false,
}: {
  kind: keyof typeof emptyKinds;
  onAction: () => void;
  compact?: boolean;
}) {
  const { icon: Icon, title, description, action } = emptyKinds[kind];
  if (compact) {
    return (
      <div className="flex items-center gap-3 text-muted-foreground">
        <Icon aria-hidden className="size-icon-xl shrink-0" />
        <div className="grid justify-items-start text-label">
          <span>{title}</span>
          <Button variant="link" size="xs" className="px-0" onClick={onAction}>
            {action}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="grid justify-items-center gap-1.5 px-3 py-8 text-center">
      <span className="mb-2 grid size-11 place-items-center rounded-panel bg-muted text-muted-foreground">
        <Icon aria-hidden className="size-icon-xl" />
      </span>
      <div className="font-semibold" role={kind === "error" ? "alert" : "status"}>
        {title}
      </div>
      <p className="text-label text-muted-foreground">{description}</p>
      <Button className="mt-3" variant={kind === "first" ? "default" : "outline"} onClick={onAction}>
        {action}
      </Button>
    </div>
  );
}

export function SettingsRow({
  title,
  description,
  checked,
  onChange,
  disabled = false,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex min-h-14 items-center justify-between gap-group py-3">
      <div className="grid min-w-0 gap-1">
        <label htmlFor={id} className={cn("text-label font-medium", !disabled && "cursor-pointer")}>
          {title}
        </label>
        <p id={id + "-desc"} className="text-caption text-muted-foreground">
          {description}
        </p>
      </div>
      <Switch
        id={id}
        aria-describedby={id + "-desc"}
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
      />
    </div>
  );
}

export function LoadingButton({
  pending,
  idleLabel,
  pendingLabel,
  done = false,
  onClick,
}: {
  pending: boolean;
  idleLabel: string;
  pendingLabel: string;
  done?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      onClick={onClick}
      disabled={pending}
      aria-busy={pending}
      className="min-w-28 gap-1.5 disabled:opacity-80"
    >
      {pending ? <Spinner aria-hidden /> : done ? <Check aria-hidden /> : null}
      {pending ? pendingLabel : idleLabel}
    </Button>
  );
}
