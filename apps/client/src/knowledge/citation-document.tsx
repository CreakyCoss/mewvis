import { useEffect, useState } from "react";
import type { KnowledgeCitation } from "@mewvis/chat-contracts";
import { evidenceRange, KnowledgeDocumentView } from "@mewvis/knowledge-app";
import { knowledgeDirectory, loadCitation, type Directory } from "./retrieval";

export function CitationDocument({
  citation,
  directory,
}: {
  citation: KnowledgeCitation;
  directory?: Promise<Directory>;
}) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof loadCitation>> | null>();
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
    // Read-only history has no live session or picker.
    void loadCitation(citation, signal, directory ?? knowledgeDirectory()).then(
      (value) => {
        if (!controller.signal.aborted) setResult(evidenceRange(value.document, value.evidence) ? value : null);
      },
      () => {
        if (!controller.signal.aborted) setResult(null);
      },
    );
    return () => controller.abort();
  }, [citation]);
  if (!result)
    return (
      <div role="status" className="py-10 text-center text-muted-foreground">
        {result === null ? "原文已更新或暂不可用，可返回查看引用片段。" : "正在读取原文…"}
      </div>
    );
  return (
    <div className="h-[55dvh] min-h-0">
      <div className="knowledge-root rounded-xl border">
        <div className="knowledge-ui h-full overflow-auto bg-card px-6 py-4">
          <KnowledgeDocumentView {...result} />
        </div>
      </div>
    </div>
  );
}
