import { useId } from "react";
import { BookOpen, Ellipsis } from "lucide-react";
import { PageHeader } from "../components/page-header";
import { Button } from "../components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { Input } from "../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Switch } from "../components/ui/switch";
import { CoverArt, coverNames, type Cover } from "./illustrations";
import type { NotebookModel } from "./use-notebook-preview";

/** Exercise actual portalled controls, validation and explicit sizes in a scope. */
export function ControlPreview({ model }: { model: NotebookModel }) {
  const id = useId();
  const { draft, setDraft } = model;
  const invalid = !draft.title.trim();
  return (
    <div className="app-panel w-full min-w-0 rounded-panel">
      <PageHeader
        title="笔记设置"
        icon={<BookOpen />}
        description="山野手记"
        titleAction={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon-xs" className="ml-auto" aria-label="更多选项">
                <Ellipsis />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuCheckboxItem
                checked={draft.pinned}
                onCheckedChange={(checked) => setDraft({ ...draft, pinned: checked === true })}
              >
                加入收藏
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setDraft({ ...draft, title: "" })}>清空标题</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
      <div className="grid gap-group p-inset text-label">
        <div className="grid gap-2">
          <label htmlFor={id + "-title"}>标题</label>
          <Input
            id={id + "-title"}
            value={draft.title}
            maxLength={24}
            autoComplete="off"
            aria-invalid={invalid}
            aria-describedby={invalid ? id + "-error" : undefined}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          />
          {invalid && (
            <p role="alert" id={id + "-error"} className="text-caption text-error">
              请输入笔记标题
            </p>
          )}
        </div>
        <div className="grid gap-2">
          <label htmlFor={id + "-cover"}>封面</label>
          <Select value={draft.cover} onValueChange={(cover) => setDraft({ ...draft, cover: cover as Cover })}>
            <SelectTrigger id={id + "-cover"} className="w-full">
              <span className="aspect-[1.6] h-[65%] overflow-hidden rounded-tag">
                <CoverArt cover={draft.cover} />
              </span>
              <SelectValue>{coverNames[draft.cover]}</SelectValue>
            </SelectTrigger>
            <SelectContent position="popper">
              {Object.entries(coverNames).map(([value, title]) => (
                <SelectItem key={value} value={value} textValue={title}>
                  <span className="w-9 overflow-hidden rounded-tag aspect-[1.6]">
                    <CoverArt cover={value as Cover} />
                  </span>
                  {title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex min-h-7 items-center justify-between pointer-coarse:min-h-(--touch-target)">
          <label htmlFor={id + "-pin"}>加入收藏</label>
          <Switch
            id={id + "-pin"}
            size="sm"
            checked={draft.pinned}
            onCheckedChange={(pinned) => setDraft({ ...draft, pinned })}
          />
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t pt-group">
          <Button type="button" disabled variant="outline">
            同步到云端
          </Button>
          <Dialog>
            <DialogTrigger asChild>
              <Button type="button" disabled={invalid}>
                查看封面
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader className="pr-10">
                <DialogTitle className="wrap-anywhere">{draft.title}</DialogTitle>
                <DialogDescription>山野手记 · {coverNames[draft.cover]}封面</DialogDescription>
              </DialogHeader>
              <div className="aspect-[2/1] overflow-hidden rounded-control">
                <CoverArt cover={draft.cover} />
              </div>
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button">完成</Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </div>
  );
}
