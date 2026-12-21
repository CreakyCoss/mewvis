import { useRef } from "react";
import { Maximize2, Minimize2, Plus, X } from "lucide-react";
import { Input } from "design-system/components/ui/input";
import { Textarea } from "design-system/components/ui/textarea";
import { AgentAvatarPicker } from "./avatar-picker";
import { AgentCategorySelector } from "./category-selector";
import type { SaveAgentInput } from "./types";

function TextList({ label, items, onChange }: { label: string; items: string[]; onChange: (items: string[]) => void }) {
  const list = useRef<HTMLDivElement>(null);
  const placeholder = "输入一条" + label;
  function replace(index: number, remove: number, rows: string[], focus?: number) {
    const next = [...items];
    next.splice(index, remove, ...rows);
    onChange(next);
    if (focus !== undefined) {
      requestAnimationFrame(() => list.current?.querySelectorAll("textarea")[focus]?.focus());
    }
  }
  const insert = (index: number) => replace(index, 0, [""], index);
  return (
    <section aria-label={label}>
      <div className="agent-field-label">
        {label}
        <button type="button" className="text-primary" aria-label={"添加" + label} onClick={() => insert(items.length)}>
          <Plus size={14} />
          添加
        </button>
      </div>
      <div
        ref={list}
        className="divide-y rounded-[9px] border border-input px-[11px] text-[13.5px] focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20"
      >
        {!items.length && (
          <button
            type="button"
            className="min-h-[34px] w-full text-left text-muted-foreground"
            onClick={() => insert(0)}
          >
            {placeholder}
          </button>
        )}
        {items.map((text, index) => (
          <div key={index} className="flex min-h-[34px] items-start gap-2">
            <span aria-hidden className="min-w-3 pt-[7px] text-[12px]/[20px] text-muted-foreground tabular-nums">
              {index + 1}
            </span>
            <textarea
              rows={1}
              aria-label={label + (index + 1)}
              placeholder={placeholder}
              value={text}
              className="field-sizing-content min-w-0 flex-1 resize-none bg-transparent py-[6px] leading-[21px] outline-none"
              onChange={(event) => replace(index, 1, [event.target.value])}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing && !event.ctrlKey && !event.metaKey) {
                  event.preventDefault();
                  insert(index + 1);
                }
              }}
              onPaste={(event) => {
                const paste = event.clipboardData.getData("text/plain");
                if (!/[\r\n]/.test(paste)) return;
                event.preventDefault();
                const { selectionStart, selectionEnd } = event.currentTarget;
                const rows = (text.slice(0, selectionStart) + paste + text.slice(selectionEnd))
                  .split(/\r\n?|\n/)
                  .map((row) => row.trim())
                  .filter(Boolean);
                if (rows.length) replace(index, 1, rows, index + rows.length - 1);
              }}
            />
            <button
              type="button"
              className="mt-1 -mr-1.5 grid size-[25px] place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
              aria-label={"移除" + label + (index + 1)}
              onClick={() => replace(index, 1, [], Math.min(index, items.length - 2))}
            >
              <X size={13} />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

export function AgentBasicFields({
  draft,
  patch,
  categories,
  expanded,
  setExpanded,
  invalid,
}: {
  draft: SaveAgentInput;
  patch: (value: Partial<SaveAgentInput>) => void;
  categories: string[];
  expanded: boolean;
  setExpanded: (value: boolean) => void;
  invalid: boolean;
}) {
  const required = (
    <span aria-hidden className="ml-1 text-destructive">
      *
    </span>
  );
  const instructions = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="flex flex-col gap-3">
      {!expanded && (
        <>
          <div className="grid grid-cols-[48px_minmax(0,1.4fr)_minmax(0,1fr)] items-end gap-x-[11px] sm:gap-x-4 sm:grid-cols-[56px_minmax(0,1.8fr)_minmax(0,1fr)]">
            <AgentAvatarPicker value={draft.avatar} onChange={(avatar) => patch({ avatar })} />
            <div>
              <label className="agent-field-label" htmlFor="agent-name">
                名称{required}
              </label>
              <Input
                id="agent-name"
                aria-required
                aria-invalid={invalid && !draft.name.trim()}
                value={draft.name}
                placeholder="给智能体取个名字"
                onChange={(event) => patch({ name: event.target.value })}
              />
            </div>
            <div>
              <label className="agent-field-label" htmlFor="agent-category">
                分类{required}
              </label>
              <AgentCategorySelector
                id="agent-category"
                value={draft.category}
                options={categories}
                onChange={(category) => patch({ category })}
              />
            </div>
          </div>
          <div>
            <label className="agent-field-label" htmlFor="agent-summary">
              简介
            </label>
            <Input
              id="agent-summary"
              value={draft.summary}
              placeholder="用一句话介绍智能体的用途"
              onChange={(event) => patch({ summary: event.target.value })}
            />
          </div>
        </>
      )}
      <div>
        <div className="agent-field-label">
          <label htmlFor="agent-instructions">工作指令{required}</label>
          <button
            type="button"
            className="text-muted-foreground hover:text-primary"
            aria-expanded={expanded}
            onClick={() => {
              setExpanded(!expanded);
              instructions.current?.focus();
            }}
          >
            {expanded ? (
              <>
                <Minimize2 size={13} />
                收起
              </>
            ) : (
              <>
                <Maximize2 size={13} />
                展开编辑
              </>
            )}
          </button>
        </div>
        <Textarea
          id="agent-instructions"
          ref={instructions}
          value={draft.instructions}
          aria-required
          aria-invalid={invalid && !draft.instructions.trim()}
          className="resize-none px-[11px] py-2 leading-[1.67]"
          style={{ minHeight: expanded ? "clamp(90px, 100dvh - 256px, 460px)" : 90 }}
          placeholder="描述智能体的职责、工作步骤和输出要求"
          onChange={(event) => patch({ instructions: event.target.value })}
        />
      </div>
      {!expanded && (
        <>
          <TextList label="适用场景" items={draft.useCases} onChange={(useCases) => patch({ useCases })} />
          <TextList
            label="示例任务"
            items={draft.starterPrompts}
            onChange={(starterPrompts) => patch({ starterPrompts })}
          />
        </>
      )}
    </div>
  );
}
