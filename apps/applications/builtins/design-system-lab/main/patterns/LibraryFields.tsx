import { useId, useRef, useState, type RefObject } from "react";
import { BookPlus, Pencil } from "lucide-react";
import { useDraftGuard, type LeaveGuard } from "./useDraftGuard";
import { FormDialog } from "design-system/components/form-dialog";
import { SegmentedControl } from "design-system/components/segmented-control";
import { SettingsRow } from "design-system/components/settings-row";
import { Alert, AlertDescription } from "design-system/components/ui/alert";
import { Input } from "design-system/components/ui/input";
import { Switch } from "design-system/components/ui/switch";
import { Textarea } from "design-system/components/ui/textarea";
import { spaces, useSimulatedSave, validateName, type Draft, type Library } from "./libraries";

type EditorProps = {
  items: Library[];
  guard?: LeaveGuard;
  current?: Library | undefined;
  onSave: (draft: Draft) => void;
  failNext?: boolean;
  onFailed?: () => void;
};

const blank: Draft = { name: "", scope: "personal", description: "", favorite: false };

// A keyed editor is mounted per record. Closing, switching records and going back share one guard.
export function useLibraryDraft({ current, items, onSave, failNext, onFailed, guard }: EditorProps) {
  const original = current ?? blank;
  const [draft, setDraft] = useState<Draft>(original);
  const [validated, setValidated] = useState(false);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { pending, save } = useSimulatedSave();
  const error = validateName(draft.name, items, current?.id);
  const dirty =
    draft.name !== original.name ||
    draft.scope !== original.scope ||
    draft.description !== original.description ||
    draft.favorite !== original.favorite;

  function reset() {
    setDraft(original);
    setValidated(false);
    setFailed(false);
  }

  const protection = useDraftGuard(dirty, pending, reset, guard);

  function submit() {
    if (pending) return;
    setValidated(true);
    if (error) {
      input.current?.focus();
      return;
    }
    setFailed(false);
    save(() => {
      if (failNext) {
        setFailed(true);
        onFailed?.();
        input.current?.focus();
      } else {
        onSave(draft);
      }
    });
  }

  return {
    draft,
    input,
    dirty,
    failed,
    pending,
    reset,
    submit,
    ...protection,
    error: validated ? error : "",
    update: (patch: Partial<Draft>) => setDraft((value) => ({ ...value, ...patch })),
  };
}

export function LibraryFields({ editor }: { editor: ReturnType<typeof useLibraryDraft> }) {
  const id = useId();
  const { draft, error, update, failed, input, pending } = editor;
  return (
    <>
      <div className="grid gap-2">
        <label htmlFor={id} className="font-medium">
          知识库名称
        </label>
        <Input
          id={id}
          ref={input}
          aria-required="true"
          aria-invalid={!!error}
          aria-describedby={id + "-hint"}
          maxLength={24}
          autoComplete="off"
          value={draft.name}
          placeholder="例如，项目资料"
          onChange={(event) => update({ name: event.target.value })}
        />
        <div id={id + "-hint"} className="flex justify-between gap-2 text-caption text-muted-foreground">
          {error ? (
            <span role="alert" className="text-error">
              {error}
            </span>
          ) : (
            <span>名称不可重复</span>
          )}
          <span className="shrink-0 tabular-nums">{draft.name.length} / 24</span>
        </div>
      </div>
      <div className="grid gap-2">
        <span className="font-medium">所属空间</span>
        <SegmentedControl
          label="所属空间"
          options={spaces}
          value={draft.scope}
          onChange={(scope) => update({ scope })}
        />
      </div>
      <div className="grid gap-2">
        <label htmlFor={id + "-description"} className="font-medium">
          说明<span className="ml-2 text-caption font-normal text-muted-foreground">选填</span>
        </label>
        <Textarea
          id={id + "-description"}
          maxLength={200}
          rows={3}
          placeholder="简要说明要存放的内容"
          className="max-h-40 min-h-20 resize-y text-label"
          value={draft.description}
          onChange={(event) => update({ description: event.target.value })}
        />
      </div>
      <SettingsRow title="加入收藏" description="在收藏筛选中快速找到它" className="border-t pb-0">
        {(control) => (
          <Switch
            {...control}
            checked={draft.favorite}
            disabled={pending}
            onCheckedChange={(favorite) => update({ favorite })}
          />
        )}
      </SettingsRow>
      {failed && (
        <Alert variant="error">
          <AlertDescription>保存失败，已保留你的修改。请重试。</AlertDescription>
        </Alert>
      )}
    </>
  );
}

export function LibraryDialog({
  onClose,
  trigger,
  ...props
}: EditorProps & { onClose: () => void; trigger?: RefObject<HTMLElement | null> }) {
  const editor = useLibraryDraft(props);
  const editing = !!props.current;
  return (
    <>
      <FormDialog
        open
        title={editing ? "编辑知识库" : "新建知识库"}
        description="示例数据只保留在本次预览中。"
        icon={editing ? <Pencil /> : <BookPlus />}
        initialFocusRef={editor.input}
        {...(trigger && { returnFocusRef: trigger })}
        pending={editor.pending}
        submitLabel={editor.failed ? "重试" : editing ? "保存修改" : "创建"}
        pendingLabel={editing ? "保存中" : "创建中"}
        onRequestClose={() => editor.requestLeave(onClose)}
        onSubmit={editor.submit}
      >
        <LibraryFields editor={editor} />
      </FormDialog>
      {editor.discard}
    </>
  );
}
