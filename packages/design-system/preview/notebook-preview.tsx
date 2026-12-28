"use client";

import { useId, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import {
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Sparkles,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { InputGroup, InputGroupInput } from "../components/ui/input-group";
import { Switch } from "../components/ui/switch";
import { Textarea } from "../components/ui/textarea";
import { cn } from "../lib/utils";
import { CoverArt, coverNames, Landscape, type Cover } from "./illustrations";
import type { NotebookModel, PreviewNote } from "./use-notebook-preview";

type PreviewProps = { model: NotebookModel };
type NoteProps = PreviewProps & { note: PreviewNote };

const panel = "flex min-w-0 flex-col gap-group p-[min(var(--space-inset),6cqi)]";
const heading = "text-[length:calc(var(--text-body-size)+0.1875rem)] leading-snug font-semibold tracking-tight";

// Built-in apps run in a sandbox without allow-forms. Keep both the pointer
// and keyboard action local, including when Enter confirms IME composition.
function onEnter(event: KeyboardEvent<HTMLInputElement>, action: () => void) {
  if (event.key !== "Enter" || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
  event.preventDefault();
  action();
}

function NotebookHeading({ title }: { title: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className={heading}>{title}</h3>
      <span className="flex items-center gap-1.5 text-caption text-muted-foreground">
        <BookOpen className="size-4" aria-hidden />
        山野手记
      </span>
    </div>
  );
}

function NoteForm({ model, save }: PreviewProps & { save: () => void }) {
  const title = useId();
  const body = useId();
  const pin = useId();
  const { draft, setDraft, cancel } = model;
  return (
    <div role="form" className={panel} aria-label="新建笔记">
      <NotebookHeading title="新建笔记" />
      <div className="grid gap-2">
        <label htmlFor={title} className="text-label font-medium">
          标题
        </label>
        <Input
          id={title}
          data-preview-entry=""
          autoComplete="off"
          required
          maxLength={24}
          placeholder="输入笔记标题"
          value={draft.title}
          onKeyDown={(event) => onEnter(event, save)}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
        />
      </div>
      <div className="grid gap-2">
        <label htmlFor={body} className="text-label font-medium">
          正文
        </label>
        <Textarea
          id={body}
          rows={2}
          maxLength={500}
          placeholder="记下沿途的见闻…"
          value={draft.body}
          className="max-h-[8lh] min-h-[calc(2lh+1.25rem)] resize-y rounded-control text-body md:text-body pointer-coarse:text-[length:max(1rem,var(--text-body-size))]"
          onChange={(event) => setDraft({ ...draft, body: event.target.value })}
        />
      </div>
      <fieldset className="min-w-0">
        <legend className="mb-2 text-label font-medium">封面</legend>
        <div className="grid grid-cols-3 gap-[clamp(8px,3cqi,14px)] p-1">
          {(Object.keys(coverNames) as Cover[]).map((cover) => (
            <button
              key={cover}
              type="button"
              aria-label={coverNames[cover] + "封面"}
              aria-pressed={cover === draft.cover}
              onClick={() => setDraft({ ...draft, cover })}
              className="app-control-focus relative h-[clamp(56px,17cqi,112px)] cursor-pointer overflow-hidden rounded-control bg-muted ring-offset-2 ring-offset-card hover:ring-1 hover:ring-primary-border focus-visible:outline-offset-[6px] aria-pressed:ring-2 aria-pressed:ring-primary"
            >
              <CoverArt cover={cover} />
              {cover === draft.cover && (
                <span className="absolute right-1.5 bottom-1.5 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground ring-2 ring-card">
                  <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
                </span>
              )}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-group">
        <div className="flex items-center gap-2.5 pointer-coarse:min-h-(--touch-target)">
          <Switch id={pin} checked={draft.pinned} onCheckedChange={(pinned) => setDraft({ ...draft, pinned })} />
          <label htmlFor={pin} className="cursor-pointer text-label font-medium">
            加入收藏
          </label>
        </div>
        <div className="ml-auto flex flex-wrap justify-end gap-2">
          <Button className="min-w-16" type="button" variant="outline" data-preview-nav="" onClick={cancel}>
            取消
          </Button>
          <Button className="px-4" type="button" onClick={save} disabled={!draft.title.trim()}>
            保存笔记
          </Button>
        </div>
      </div>
    </div>
  );
}

function Pin({ model, note }: NoteProps) {
  const pinned = model.pins.includes(note.id);
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={pinned ? "text-primary" : "text-muted-foreground"}
      aria-label={`${pinned ? "取消收藏" : "收藏"}《${note.title}》`}
      aria-pressed={pinned}
      onClick={() => model.togglePin(note.id)}
    >
      <Bookmark aria-hidden className={cn("size-[18px]", pinned && "fill-current")} />
    </Button>
  );
}

function NoteLink({ model, note, reference = false }: NoteProps & { reference?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "group/note app-control-focus flex min-w-0 cursor-pointer items-center gap-3 rounded-control text-left",
        reference
          ? "w-full border bg-background p-2.5 hover:border-primary-border hover:bg-accent"
          : "flex-1 py-[calc(var(--space-group)*0.62)] hover:text-primary",
      )}
      aria-label={`${reference ? "查看引用" : "打开笔记"}《${note.title}》`}
      data-preview-nav=""
      data-preview-note={note.id}
      onClick={() => model.setArticle(note)}
    >
      <span
        className={cn(
          "aspect-[1.56] shrink-0 overflow-hidden",
          reference ? "w-[clamp(48px,15cqi,88px)] rounded-tag" : "w-[clamp(48px,19cqi,110px)] rounded-control",
        )}
      >
        <CoverArt cover={note.cover} />
      </span>
      <span className="grid min-w-0 gap-1">
        <strong className={cn("font-medium wrap-anywhere", reference ? "text-label" : "text-body")}>
          {note.title}
        </strong>
        {!reference && note.body.length > 0 && (
          <span className="hidden truncate text-label text-muted-foreground @[360px]:block">{note.body[0]}</span>
        )}
        <span className="flex flex-wrap items-center gap-x-1.5 text-caption text-muted-foreground">
          {reference ? (
            <>
              <BookOpen className="size-3.5" aria-hidden />
              山野手记
            </>
          ) : (
            <>
              <span className="rounded-tag bg-muted px-1.5 text-muted-foreground">{note.kind}</span>
              {note.when}
            </>
          )}
        </span>
      </span>
      {reference && <ChevronRight aria-hidden className="ml-auto size-4 shrink-0 text-muted-foreground" />}
    </button>
  );
}

function Library({ model }: PreviewProps) {
  const { notes, pins, onlySaved, showSaved, page, pages, setPage } = model;
  return (
    <section aria-label="山野手记">
      <div className="relative flex h-[clamp(90px,26cqi,164px)] items-center overflow-hidden rounded-t-[calc(var(--radius-panel)-1px)] px-[min(var(--space-inset),6cqi)]">
        <Landscape />
        <div className="relative grid gap-1.5">
          <h3 className="text-title font-semibold">山野手记</h3>
          <span className="text-caption">
            {notes.length} 篇笔记 · {pins.length} 篇收藏
          </span>
        </div>
      </div>
      <div className="px-[min(var(--space-inset),6cqi)]">
        <div className="flex flex-wrap items-stretch justify-between gap-x-2 border-b">
          <div className="flex gap-4" role="group" aria-label="查看笔记">
            {[false, true].map((saved) => (
              <button
                type="button"
                key={String(saved)}
                className="app-control-focus min-h-control cursor-pointer border-b-2 border-transparent text-label font-medium text-muted-foreground hover:text-primary aria-pressed:border-primary aria-pressed:text-primary pointer-coarse:min-h-(--touch-target)"
                aria-pressed={onlySaved === saved}
                onClick={() => showSaved(saved)}
              >
                {saved ? "已收藏" : "全部笔记"}
              </button>
            ))}
          </div>
          <Button
            type="button"
            data-preview-entry=""
            data-preview-nav=""
            className="my-2"
            aria-label="新建笔记"
            onClick={() => model.showScene("form")}
          >
            <Plus aria-hidden />
            新建
          </Button>
        </div>
        <div className="divide-y divide-border/70 py-1.5">
          {model.visible.map((note) => (
            <div key={note.id} className="flex items-center gap-2">
              <NoteLink model={model} note={note} />
              <Pin model={model} note={note} />
            </div>
          ))}
          {!model.visible.length && (
            <div className="grid min-h-40 place-content-center justify-items-center gap-1 text-label">
              <Bookmark aria-hidden className="mb-2 size-5 text-muted-foreground" />
              还没有收藏的笔记
              <Button type="button" variant="link" onClick={() => showSaved(false)}>
                查看全部笔记
              </Button>
            </div>
          )}
        </div>
        {pages > 1 && (
          <div className="flex items-center justify-center gap-3 border-t py-1 text-caption text-muted-foreground">
            <Button
              type="button"
              aria-label="上一页笔记"
              size="icon"
              variant="ghost"
              disabled={!page}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft />
            </Button>
            {page + 1} / {pages}
            <Button
              type="button"
              aria-label="下一页笔记"
              size="icon"
              variant="ghost"
              disabled={page + 1 >= pages}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

function Article({ model, note }: NoteProps) {
  return (
    <article className={panel}>
      <div className="flex items-center justify-between">
        <Button
          type="button"
          data-preview-entry=""
          data-preview-nav=""
          variant="ghost"
          onClick={() => model.setArticle(null)}
        >
          <ArrowLeft aria-hidden />
          {model.scene === "chat" ? "返回对话" : "山野手记"}
        </Button>
        <Pin model={model} note={note} />
      </div>
      <div className="h-[clamp(88px,26cqi,136px)] overflow-hidden rounded-control">
        <CoverArt cover={note.cover} />
      </div>
      <div className="grid gap-1">
        <h3 className={cn(heading, "wrap-anywhere")}>{note.title}</h3>
        <p className="text-caption text-muted-foreground">
          {note.kind} · {note.when}
        </p>
      </div>
      {note.body.length ? (
        note.body.map((line, index) => (
          <p key={index} className="wrap-anywhere">
            {line}
          </p>
        ))
      ) : (
        <p className="text-label text-muted-foreground">还没有正文</p>
      )}
    </article>
  );
}

function Chat({ model }: PreviewProps) {
  const send = () => model.ask(model.input);
  return (
    <section className={panel} aria-label="知识库对话">
      <NotebookHeading title="知识库对话" />
      <p className="max-w-[93%] self-end rounded-panel rounded-br-(--radius-tag) bg-primary-subtle px-3.5 py-2 wrap-anywhere">
        {model.message}
      </p>
      <div className="grid gap-2.5">
        <div className="flex items-center gap-2 font-semibold">
          <span className="grid size-7 place-items-center rounded-control bg-primary text-primary-foreground">
            <Sparkles aria-hidden className="size-4" />
          </span>
          Mewvis
        </div>
        <p aria-live="polite">{model.reply}</p>
        <NoteLink reference model={model} note={model.reference} />
      </div>
      <div className="flex flex-wrap gap-2">
        {model.questions.map((question) => (
          <Button
            type="button"
            key={question}
            variant="outline"
            className="border-primary-border text-caption text-primary"
            onClick={() => model.ask(question)}
          >
            {question}
            <ArrowUpRight aria-hidden className="size-3.5" />
          </Button>
        ))}
      </div>
      <InputGroup aria-label="对话输入" className="h-auto gap-1 rounded-panel bg-surface-raised p-1.5">
        <InputGroupInput
          data-preview-entry=""
          aria-label="继续提问"
          placeholder="继续提问…"
          autoComplete="off"
          maxLength={100}
          value={model.input}
          onKeyDown={(event) => onEnter(event, send)}
          onChange={(event) => model.setInput(event.target.value)}
          className="px-1.5 text-body"
        />
        <Button
          type="button"
          onClick={send}
          size="icon"
          aria-label="发送示例消息"
          className="size-control disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-none"
          disabled={!model.input.trim()}
        >
          <ArrowUp />
        </Button>
      </InputGroup>
    </section>
  );
}

export function NotebookPreview({ model }: PreviewProps) {
  const root = useRef<HTMLDivElement>(null);
  const navigating = useRef(false);
  const previousArticle = useRef<number | undefined>(undefined);
  // Pointer activation in WebKit doesn't focus buttons. Track navigation in
  // the initiating panel explicitly, so its mirror never steals focus.
  useLayoutEffect(() => {
    if (navigating.current) {
      const link = root.current?.querySelector<HTMLElement>(`[data-preview-note="${previousArticle.current}"]`);
      const target = link ?? root.current?.querySelector<HTMLElement>("[data-preview-entry]");
      target?.focus({ preventScroll: true });
      navigating.current = false;
    }
    previousArticle.current = model.article?.id;
  }, [model.scene, model.article]);

  return (
    <div
      ref={root}
      className="@container mx-auto w-full min-w-0"
      onClickCapture={(event) => {
        navigating.current = event.target instanceof Element && !!event.target.closest("[data-preview-nav]");
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && model.article) {
          event.stopPropagation();
          navigating.current = true;
          model.setArticle(null);
        }
      }}
    >
      <div className="app-panel rounded-panel text-card-foreground">
        {model.article ? (
          <Article model={model} note={model.article} />
        ) : model.scene === "form" ? (
          <NoteForm
            model={model}
            save={() => {
              if (!model.draft.title.trim()) return;
              navigating.current = true;
              model.save();
            }}
          />
        ) : model.scene === "library" ? (
          <Library model={model} />
        ) : (
          <Chat model={model} />
        )}
      </div>
    </div>
  );
}
