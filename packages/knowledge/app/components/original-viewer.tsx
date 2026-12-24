import { lazy, Suspense, useMemo, useState } from "react";
import {
  CodeXml,
  Download,
  Eye,
  File,
  FileText,
  FileType,
  Image,
} from "lucide-react";
import { Button } from "design-system/components/ui/button";
import type { OriginalFile } from "@mewvis/knowledge-sdk";
import { KnowledgeDialog } from "./layers.js";
import { downloadOriginal } from "./original-file.js";

const OriginalPdf = lazy(() => import("./original-pdf.js"));
const Markdown = lazy(() =>
  import("design-system/components/markdown").then(({ Markdown }) => ({
    default: Markdown,
  })),
);

// The attachment is a single local file. Opening it must not fetch linked resources.
function markdownImage(src: string | undefined, alt: string) {
  const label = (
    <>
      <Image size={15} />
      {alt || "图片"}
    </>
  );
  return src && /^https?:\/\//i.test(src) ? (
    <a
      className="knowledge-original-image"
      href={src}
      target="_blank"
      rel="noreferrer"
    >
      {label}
    </a>
  ) : (
    <span className="knowledge-original-image">{label}</span>
  );
}

function OriginalText({
  file,
  markdown,
}: {
  file: OriginalFile;
  markdown: boolean;
}) {
  const content = useMemo(() => new TextDecoder().decode(file.bytes), [file]);
  const [source, setSource] = useState(false);
  return (
    <>
      {markdown && (
        <div
          className="knowledge-original-tools"
          role="group"
          aria-label="Markdown 显示方式"
        >
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={!source}
            onClick={() => setSource(false)}
          >
            <Eye />
            预览
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={source}
            onClick={() => setSource(true)}
          >
            <CodeXml />
            源码
          </Button>
        </div>
      )}
      <div
        className="knowledge-original-body"
        key={source ? "source" : "preview"}
      >
        {markdown && !source ? (
          <Markdown
            content={content}
            className="knowledge-original-markdown"
            renderImage={markdownImage}
          />
        ) : (
          <pre
            className={
              source ? "knowledge-original-source" : "knowledge-original-text"
            }
          >
            {content}
          </pre>
        )}
      </div>
    </>
  );
}

export function OriginalViewer({
  file,
  onClose,
}: {
  file: OriginalFile;
  onClose: () => void;
}) {
  const media = file.mediaType.split(";")[0]!.trim().toLowerCase();
  const pdf = media === "application/pdf" || /\.pdf$/i.test(file.fileName);
  const markdown =
    /^text\/(x-)?markdown$/.test(media) ||
    /\.(md|markdown)$/i.test(file.fileName);
  const kind = pdf ? "pdf" : markdown ? "markdown" : "text";
  const Icon = pdf ? FileType : markdown ? FileText : File;
  return (
    <KnowledgeDialog
      className={"knowledge-original-dialog is-" + kind}
      title={
        <>
          <Icon size={18} />
          <span title={file.fileName}>{file.fileName}</span>
        </>
      }
      onClose={onClose}
    >
      <Suspense
        fallback={
          <div className="knowledge-original-body">
            <p role="status">正在加载原件…</p>
          </div>
        }
      >
        {pdf ? (
          <OriginalPdf file={file} />
        ) : (
          <OriginalText file={file} markdown={markdown} />
        )}
      </Suspense>
      <Button
        className="knowledge-original-download"
        variant="ghost"
        size="sm"
        aria-label="下载原件"
        title="下载原件"
        onClick={() => downloadOriginal(file)}
      >
        <Download />
        <span>下载原件</span>
      </Button>
    </KnowledgeDialog>
  );
}
