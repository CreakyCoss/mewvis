import { createContext, useContext, useState, type PropsWithChildren, type ReactNode } from "react";
import { BookOpenText, FileText } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "design-system/components/ui/dialog";
import type { ChatKnowledge, KnowledgeCitation } from "../../core";

// Only the host can resolve a citation to a current document. Sandbox UIs use the saved excerpt.
export const DocumentRenderer = createContext<((ref: KnowledgeCitation) => ReactNode) | undefined>(undefined);
const CitationText = createContext<((text: string) => ReactNode) | undefined>(undefined);
export const useCitationText = () => useContext(CitationText);

export function KnowledgeSources({ knowledge, children }: PropsWithChildren<{ knowledge?: ChatKnowledge }>) {
  const [index, setIndex] = useState<number>();
  const [original, setOriginal] = useState(false);
  const renderDocument = useContext(DocumentRenderer);
  if (!knowledge) return children;
  const { citations, notice } = knowledge;
  const source = index === undefined ? undefined : citations[index];
  const choose = (i: number) => {
    setOriginal(false);
    setIndex(i);
  };
  const renderText = (text: string) =>
    text.split(/(\[R[1-9]\d*\])/g).map((part, i) => {
      if (i % 2 === 0) return part;
      const n = Number(part.slice(2, -1)) - 1;
      return citations[n] ? (
        <button
          type="button"
          key={i}
          onClick={() => choose(n)}
          title={citations[n].title}
          className="mx-0.5 cursor-pointer rounded bg-primary/10 px-1 text-xs font-medium text-primary hover:underline"
        >
          {part}
        </button>
      ) : (
        part
      );
    });
  return (
    <CitationText.Provider value={citations.length ? renderText : undefined}>
      {children}
      {notice && (
        <p className="mt-2 text-xs text-muted-foreground" role="status">
          {notice}
        </p>
      )}
      {citations.length > 0 && (
        <div
          className="mt-3 flex flex-wrap items-center gap-1.5 border-t pt-2.5 text-xs text-muted-foreground"
          aria-label="本轮检索来源"
        >
          <BookOpenText className="size-3.5" />
          检索来源
          {citations.map((item, i) => (
            <button
              type="button"
              key={i}
              className="flex max-w-48 items-center gap-1 rounded-md border bg-background px-2 py-1 hover:border-primary/50 hover:text-primary"
              title={item.library + " / " + item.title}
              onClick={() => choose(i)}
            >
              <span className="text-primary">R{i + 1}</span>
              <span className="truncate">{item.title}</span>
            </button>
          ))}
        </div>
      )}
      {source && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setIndex(undefined);
          }}
        >
          <DialogContent className="!flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-[720px]">
            <div className="space-y-2 pr-9">
              <DialogTitle className="break-words">
                <span className="mr-2 text-primary">R{index! + 1}</span>
                {source.title}
              </DialogTitle>
              <DialogDescription className="break-words">
                {[source.library, source.location].filter(Boolean).join(" · ")}
              </DialogDescription>
            </div>
            {original && renderDocument ? (
              renderDocument(source)
            ) : (
              <div className="min-h-0 overflow-auto rounded-lg border-l-2 border-primary bg-muted/60 p-4 leading-7 whitespace-pre-wrap [overflow-wrap:anywhere]">
                {source.text}
              </div>
            )}
            {source.document && renderDocument && (
              <Button type="button" className="self-end" variant="outline" onClick={() => setOriginal(!original)}>
                <FileText />
                {original ? "查看引用片段" : "定位到原文"}
              </Button>
            )}
          </DialogContent>
        </Dialog>
      )}
    </CitationText.Provider>
  );
}
