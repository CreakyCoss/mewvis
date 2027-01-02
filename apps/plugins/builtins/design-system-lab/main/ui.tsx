import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { writeClipboardText } from "@mewvis/plugin-sdk/browser";
import { Check, ChevronRight, Copy, TriangleAlert } from "lucide-react";
import { AppearanceScope } from "design-system/components/appearance-scope";
import { SegmentedControl } from "design-system/components/segmented-control";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "design-system/components/ui/dialog";
import { Textarea } from "design-system/components/ui/textarea";
import { cn } from "design-system/lib/utils";
import type { NotebookModel } from "design-system/preview";
import { contrastRatio, type ResolvedAppearance } from "design-system/lib/appearance";
import { pages, scenes, type Page } from "./catalog";
import type { Samples } from "./samples";

export const Navigate = createContext<(page: Page) => void>(() => {});
const CopyText = createContext<(text: string, trigger: HTMLButtonElement) => void>(() => {});

export function CopyFeedback({ appearance, children }: { appearance: ResolvedAppearance; children: ReactNode }) {
  const [message, setMessage] = useState("");
  const [manual, setManual] = useState("");
  const previous = useRef<HTMLButtonElement>(null);
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  async function copy(text: string, trigger: HTMLButtonElement) {
    window.clearTimeout(timer.current);
    setMessage("");
    try {
      await writeClipboardText(text);
      setMessage(text.includes("\n") ? "已复制组件示例" : `已复制 ${text}`);
      timer.current = window.setTimeout(() => setMessage(""), 2200);
    } catch {
      previous.current = trigger;
      setManual(text);
    }
  }
  return (
    <CopyText.Provider value={copy}>
      {children}
      <AppearanceScope appearance={appearance} className="contents">
        <div
          role="status"
          className="lab-copy-feedback pointer-events-none fixed inset-x-4 bottom-6 z-50 flex justify-center"
        >
          {message && (
            <span className="rounded-control border bg-popover px-4 py-2 text-label text-popover-foreground shadow-(--shadow-floating)">
              {message}
            </span>
          )}
        </div>
        <Dialog
          open={!!manual}
          onOpenChange={(open) => {
            if (!open) setManual("");
          }}
        >
          <DialogContent
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              previous.current?.focus({ preventScroll: true });
            }}
          >
            <DialogTitle>手动复制</DialogTitle>
            <DialogDescription>当前无法写入剪贴板，请复制下方内容。</DialogDescription>
            <Textarea
              aria-label="待复制内容"
              readOnly
              value={manual}
              onFocus={(event) => event.currentTarget.select()}
              className="max-h-[45dvh] resize-none rounded-control font-mono text-caption"
            />
          </DialogContent>
        </Dialog>
      </AppearanceScope>
    </CopyText.Provider>
  );
}

export function CopyValue({
  value,
  children,
  label,
  className,
}: {
  value: string;
  children?: ReactNode;
  label?: string;
  className?: string;
}) {
  const copy = useContext(CopyText);
  const action = label ?? `复制 ${value}`;
  return (
    <button
      type="button"
      onClick={(event) => copy(value, event.currentTarget)}
      title={action}
      aria-label={action}
      className={cn(
        "app-control-focus group/copy inline-flex w-fit max-w-full cursor-pointer items-center gap-1.5 rounded-tag text-left font-mono text-caption break-all text-muted-foreground hover:text-primary",
        className,
      )}
    >
      {children ?? value}
      <Copy
        className="size-3 shrink-0 opacity-0 group-hover/copy:opacity-100 group-focus-visible/copy:opacity-100"
        aria-hidden
      />
    </button>
  );
}

export function SectionTitle({ title, page, children }: { title: string; page?: Page; children?: ReactNode }) {
  const navigate = useContext(Navigate);
  return (
    <div className="lab-section-heading">
      <h2 className="text-body font-semibold">
        {page ? (
          <button type="button" className="lab-link" onClick={() => navigate(page)} title={pages[page].label}>
            {title}
            <ChevronRight aria-hidden className="size-icon-sm text-muted-foreground" />
          </button>
        ) : (
          title
        )}
      </h2>
      {children}
    </div>
  );
}

export function ScenePicker({ model }: { model: NotebookModel }) {
  return (
    <SegmentedControl size="sm" label="预览场景" options={scenes} value={model.scene} onChange={model.showScene} />
  );
}

export function Ratios({ samples }: { samples: Samples }) {
  const { color } = samples;
  const results = [
    ["正文", contrastRatio(color.foreground, color.background)],
    ["主按钮", contrastRatio(color["primary-foreground"], color.primary)],
  ] as const;
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2 text-caption text-muted-foreground tabular-nums">
      {results.map(([name, ratio]) => (
        <span key={name} className="flex items-center gap-1">
          {ratio >= 4.5 ? (
            <Check aria-label="达标" className="size-icon-sm text-success" />
          ) : (
            <TriangleAlert className="size-icon-sm text-error" aria-label="低于 4.5 比 1" />
          )}
          {name}对比度 <span className="font-mono text-foreground">{ratio.toFixed(2)}∶1</span>
        </span>
      ))}
    </div>
  );
}

export function useMedia(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}
