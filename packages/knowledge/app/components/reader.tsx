import { useEffect, useRef, type ReactNode } from "react";
import type {
  KnowledgeDocument,
  KnowledgeSearchHit,
} from "@mewvis/knowledge-sdk";
import { evidenceRange } from "./helpers.js";
export interface KnowledgeDocumentViewProps {
  readonly document: KnowledgeDocument;
  readonly evidence?: KnowledgeSearchHit;
  /** Import previews include the document title inside the paper. */
  readonly showTitle?: boolean;
}
/** Readable, escaped standard text. Unicode code-point source ranges remain aligned with the service. */
export function KnowledgeDocumentView({
  document,
  evidence,
  showTitle = false,
}: KnowledgeDocumentViewProps) {
  const range = evidenceRange(document, evidence);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (range)
      container.current
        ?.querySelector("mark")
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [document.id, document.revision, evidence?.id]);
  let offset = 0;
  let inCode = false;
  const lines = document.text.split("\n");
  return (
    <div className="knowledge-document" ref={container}>
      {lines.map((line, index) => {
        const start = offset,
          chars = Array.from(line);
        offset += chars.length + 1;
        if (
          !showTitle &&
          index === 0 &&
          /^#\s/.test(line) &&
          line.replace(/^#\s+/, "").trim() ===
            document.title.replace(/\.(md|markdown|txt)$/i, "")
        )
          return null;
        if (line.startsWith("```")) {
          inCode = !inCode;
          return (
            <div key={index} className="knowledge-code-boundary">
              {line.slice(3)}
            </div>
          );
        }
        if (!line.trim())
          return <div key={index} className="knowledge-paragraph-gap" />;
        let prefix = 0;
        const heading = !inCode ? /^(#{1,6})\s+/.exec(line) : null;
        const list = !inCode ? /^[-*]\s+/.exec(line) : null;
        if (heading) prefix = Array.from(heading[0]).length;
        if (list) prefix = Array.from(list[0]).length;
        const content: ReactNode[] = [];
        const textStart = start + prefix;
        const visible = chars.slice(prefix);
        if (
          range &&
          range.start < start + chars.length &&
          range.end > textStart
        ) {
          const from = Math.max(0, range.start - textStart),
            to = Math.min(visible.length, range.end - textStart);
          content.push(
            visible.slice(0, from).join(""),
            <mark key="evidence">{visible.slice(from, to).join("")}</mark>,
            visible.slice(to).join(""),
          );
        } else content.push(visible.join(""));
        if (inCode) return <pre key={index}>{content}</pre>;
        if (heading)
          return (
            <h2
              key={index}
              className={
                heading[1]!.length > 2 ? "knowledge-small-heading" : undefined
              }
            >
              {content}
            </h2>
          );
        if (list)
          return (
            <p key={index} className="knowledge-list-line">
              {content}
            </p>
          );
        return <p key={index}>{content}</p>;
      })}
    </div>
  );
}
