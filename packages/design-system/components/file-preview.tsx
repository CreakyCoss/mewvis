import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { formatFileSize, previewKind } from "../lib/files";
import { cn } from "../lib/utils";

type FilePreviewProps = {
  file: File;
  className?: string;
};

const textLimit = 64 * 1024;

/** Never mount an arbitrary file as a document. Only display bounded plain text or raster images. */
export function FilePreview({ file, className }: FilePreviewProps) {
  const [preview, setPreview] = useState<{ file: File; content?: string; error?: boolean }>();
  const kind = previewKind(file);
  useEffect(() => {
    let active = true;
    if (kind === "image") {
      const url = URL.createObjectURL(file);
      setPreview({ file, content: url });
      return () => URL.revokeObjectURL(url);
    }
    if (kind === "text") {
      file
        .slice(0, textLimit)
        .text()
        .then(
          (content) => {
            if (active) setPreview({ file, content });
          },
          () => {
            if (active) setPreview({ file, error: true });
          },
        );
    } else setPreview(undefined);
    return () => {
      active = false;
    };
  }, [file, kind]);
  const current = preview?.file === file ? preview : undefined;
  return (
    <figure data-slot="file-preview" className={cn("min-w-0 overflow-hidden rounded-panel border bg-card", className)}>
      <figcaption className="flex min-w-0 items-center gap-2 px-3 py-2 text-label">
        <FileText aria-hidden className="size-icon shrink-0 text-muted-foreground" />
        <span title={file.name} className="min-w-0 flex-1 truncate">
          {file.name}
        </span>
        <span className="shrink-0 text-caption text-muted-foreground">{formatFileSize(file.size)}</span>
      </figcaption>
      <div className="min-w-0 border-t bg-surface/50 p-3 text-label">
        {current?.error || kind === "metadata" ? (
          <p role="status" className="text-muted-foreground">
            无法预览此文件。
          </p>
        ) : current?.content === undefined ? (
          <p role="status">正在读取…</p>
        ) : kind === "image" ? (
          <img
            src={current.content}
            alt={file.name}
            className="mx-auto max-h-72 max-w-full object-contain"
            onError={() => setPreview({ file, error: true })}
          />
        ) : (
          <>
            <pre
              tabIndex={0}
              aria-label="文件内容"
              className="app-control-focus max-h-64 overflow-auto font-mono text-caption whitespace-pre-wrap wrap-anywhere"
            >
              {current.content || "文件为空"}
            </pre>
            {file.size > textLimit && <p className="mt-2 text-caption text-muted-foreground">仅显示前 64 KB。</p>}
          </>
        )}
      </div>
    </figure>
  );
}
