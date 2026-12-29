import { useEffect, useId, useRef, useState } from "react";
import { BookOpen, BookPlus, Folder, Layers, Mountain, NotebookText, Plus, Star, UserRound, Users } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "design-system/components/ui/dialog";
import { Input } from "design-system/components/ui/input";
import { cn } from "design-system/lib/utils";
import {
  EmptyState,
  FilterBar,
  initialFilters,
  LoadingButton,
  SegmentedControl,
  SettingsRow,
  type Scope,
} from "./Controls";

const covers = {
  design: { Icon: Layers, style: "bg-primary-subtle text-primary" },
  field: { Icon: Mountain, style: "bg-success-subtle text-success" },
  reading: { Icon: BookOpen, style: "bg-warning-subtle text-warning" },
  meeting: { Icon: NotebookText, style: "bg-info-subtle text-info" },
  folder: { Icon: Folder, style: "bg-muted text-muted-foreground" },
};

type Library = {
  name: string;
  scope: Exclude<Scope, "all">;
  favorite: boolean;
  documents: number;
  cover?: keyof typeof covers;
};

const examples: Library[] = [
  {
    name: "产品设计",
    scope: "team",
    favorite: true,
    documents: 24,
    cover: "design",
  },
  {
    name: "山野手记",
    scope: "personal",
    favorite: false,
    documents: 12,
    cover: "field",
  },
  {
    name: "阅读摘录",
    scope: "personal",
    favorite: true,
    documents: 8,
    cover: "reading",
  },
  {
    name: "会议纪要",
    scope: "team",
    favorite: false,
    documents: 6,
    cover: "meeting",
  },
];

export function useSimulatedSave() {
  const [pending, setPending] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );
  return {
    pending,
    save(onComplete: () => void) {
      if (timer.current !== null) return;
      setPending(true);
      timer.current = window.setTimeout(() => {
        timer.current = null;
        setPending(false);
        onComplete();
      }, 1000);
    },
  };
}

export function FormDialog({
  open,
  onClose,
  onCreate,
  libraries = examples,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (item: Library) => void;
  libraries?: Library[];
}) {
  const [name, setName] = useState("");
  const [scope, setScope] = useState<Library["scope"]>("personal");
  const [favorite, setFavorite] = useState(false);
  const [validated, setValidated] = useState(false);
  const { pending, save } = useSimulatedSave();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const title = name.trim();
  const error = !title
    ? "请输入知识库名称"
    : libraries.some((library) => library.name === title)
      ? "已有同名知识库，请换个名称"
      : "";
  const invalid = validated && Boolean(error);

  function close() {
    onClose();
    setName("");
    setValidated(false);
    setScope("personal");
    setFavorite(false);
  }

  // The application sandbox allows scripts, but does not allow native form submissions.
  function submit() {
    if (pending) return;
    setValidated(true);
    if (error) {
      input.current?.focus();
      return;
    }
    save(() => {
      onCreate({ name: title, scope, favorite, documents: 0 });
      close();
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value && !pending) close();
      }}
    >
      <DialogContent
        className="proposal-dialog"
        showCloseButton={!pending}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          if (document.activeElement instanceof HTMLElement) trigger.current = document.activeElement;
          input.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          if (trigger.current?.isConnected) {
            event.preventDefault();
            trigger.current.focus({ preventScroll: true });
          }
        }}
      >
        <div role="form" aria-label="知识库信息">
          <DialogHeader className="flex-row items-center gap-3 border-b bg-surface-raised p-inset pr-16">
            <span className="grid size-10 shrink-0 place-items-center rounded-control bg-primary-subtle text-primary">
              <BookPlus aria-hidden className="size-icon-lg" />
            </span>
            <div className="grid gap-1">
              <DialogTitle>新建知识库</DialogTitle>
              <DialogDescription>示例数据只保留在本次预览中。</DialogDescription>
            </div>
          </DialogHeader>
          <div className="min-h-0 overflow-y-auto bg-background px-inset">
            <fieldset disabled={pending} className="grid min-w-0 gap-group py-inset">
              <div className="grid gap-2">
                <label htmlFor={id} className="font-medium">
                  知识库名称
                </label>
                <Input
                  ref={input}
                  id={id}
                  aria-required="true"
                  aria-invalid={invalid}
                  aria-describedby={id + "-hint"}
                  maxLength={24}
                  autoComplete="off"
                  value={name}
                  placeholder="例如，项目资料"
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      submit();
                    }
                  }}
                />
                <div className="flex justify-between gap-2 text-caption text-muted-foreground" id={id + "-hint"}>
                  {invalid ? (
                    <span role="alert" className="text-error">
                      {error}
                    </span>
                  ) : (
                    <span>名称不可重复</span>
                  )}
                  <span className="shrink-0 tabular-nums">{name.length} / 24</span>
                </div>
              </div>
              <div className="grid gap-2">
                <span className="font-medium">所属空间</span>
                <SegmentedControl
                  label="所属空间"
                  options={{ personal: "个人", team: "团队" }}
                  value={scope}
                  onChange={setScope}
                />
              </div>
              <div className="border-t">
                <SettingsRow
                  title="加入收藏"
                  description="在收藏筛选中快速找到它"
                  checked={favorite}
                  onChange={setFavorite}
                  disabled={pending}
                />
              </div>
            </fieldset>
          </div>
          <DialogFooter className="m-0 flex-row items-center justify-end border-t bg-card px-inset py-3">
            <Button type="button" variant="outline" disabled={pending} onClick={close}>
              取消
            </Button>
            <LoadingButton pending={pending} idleLabel="创建" pendingLabel="创建中" onClick={submit} />
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function LibraryScene({ empty = false }: { empty?: boolean }) {
  const [libraries, setLibraries] = useState(examples);
  const [filters, setFilters] = useState(empty ? { ...initialFilters, query: "未命名" } : initialFilters);
  const [open, setOpen] = useState(false);
  const results = libraries.filter(
    (item) =>
      (filters.scope === "all" || filters.scope === item.scope) &&
      (!filters.favorites || item.favorite) &&
      item.name.toLowerCase().includes(filters.query.trim().toLowerCase()),
  );
  if (filters.alphabetical) results.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
  const filtered = filters.query || filters.favorites || filters.scope !== "all" || filters.alphabetical;
  return (
    <div className="proposal-library">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-body font-semibold">知识库</h2>
        <Button onClick={() => setOpen(true)}>
          <Plus aria-hidden />
          新建知识库
        </Button>
      </div>
      <FilterBar value={filters} onChange={setFilters} />
      {results.length ? (
        <>
          <div className="mt-3 flex min-h-8 items-center justify-between gap-2 text-caption text-muted-foreground">
            <output>共 {results.length} 个知识库</output>
            {filtered && (
              <button
                type="button"
                className="app-control-focus app-touch-target cursor-pointer rounded-tag text-primary hover:underline"
                onClick={() => setFilters(initialFilters)}
              >
                重置筛选
              </button>
            )}
          </div>
          <ul className="mt-1 divide-y border-t">
            {results.map((item) => {
              const team = item.scope === "team";
              const { Icon, style } = covers[item.cover ?? "folder"];
              const ScopeIcon = team ? Users : UserRound;
              return (
                <li key={item.name} className="flex items-center gap-3 py-3 last:pb-0">
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-control", style)}>
                    <Icon aria-hidden className="size-icon" />
                  </span>
                  <div className="proposal-book">
                    <span className="text-label font-medium wrap-anywhere">{item.name}</span>
                    <span className="proposal-scope">
                      <ScopeIcon aria-hidden className="size-icon-sm" />
                      {team ? "团队" : "个人"}
                    </span>
                    <span className="text-caption text-muted-foreground">{item.documents} 篇文档</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={"收藏" + item.name}
                    aria-pressed={item.favorite}
                    className={item.favorite ? "text-warning" : "text-muted-foreground"}
                    onClick={() =>
                      setLibraries((items) =>
                        items.map((lib) => (lib === item ? { ...lib, favorite: !lib.favorite } : lib)),
                      )
                    }
                  >
                    <Star aria-hidden className={item.favorite ? "fill-current" : ""} />
                  </Button>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <EmptyState kind="filtered" onAction={() => setFilters(initialFilters)} />
      )}
      <FormDialog
        open={open}
        libraries={libraries}
        onClose={() => setOpen(false)}
        onCreate={(item) => {
          setLibraries((list) => [item, ...list]);
          setFilters(initialFilters);
        }}
      />
    </div>
  );
}
