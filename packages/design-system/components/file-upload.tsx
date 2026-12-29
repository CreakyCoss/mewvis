import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { Upload } from "lucide-react";
import { acceptsFile, formatFileSize } from "../lib/files";
import { cn } from "../lib/utils";

type FileUploadProps = {
  label?: string;
  description?: ReactNode;
  accept?: string;
  multiple?: boolean;
  maxSize?: number;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
  className?: string;
};

/** Validate the entire batch before handing local files to the caller. No transport or persistence. */
export function FileUpload({
  label = "选择文件",
  description,
  accept = "",
  multiple = false,
  maxSize,
  disabled,
  onFiles,
  className,
}: FileUploadProps) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const hintId = useId();
  function pick(files: File[]) {
    if (disabled || !files.length) return;
    if (!multiple && files.length > 1) return setError("请一次选择一个文件。");
    for (const file of files) {
      if (!acceptsFile(file, accept)) return setError("不支持此文件类型：" + file.name);
      if (maxSize !== undefined && file.size > maxSize)
        return setError(file.name + " 超过 " + formatFileSize(maxSize) + " 的大小限制。");
    }
    setError("");
    onFiles(files);
  }
  function drag(event: DragEvent) {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = disabled ? "none" : "copy";
    setDragging(!disabled);
  }
  return (
    <div data-slot="file-upload" className={cn("grid min-w-0 gap-2", className)}>
      <input
        hidden
        type="file"
        ref={input}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          pick(files);
        }}
      />
      <button
        type="button"
        disabled={disabled}
        aria-label={label}
        aria-describedby={hintId}
        data-dragging={dragging || undefined}
        className="app-control-focus grid min-w-0 cursor-pointer justify-items-center gap-2 rounded-panel border border-dashed bg-surface/50 p-inset text-center text-label wrap-anywhere hover:border-primary hover:bg-primary-subtle/40 disabled:cursor-not-allowed disabled:opacity-50 data-dragging:border-primary data-dragging:bg-primary-subtle"
        onClick={() => input.current?.click()}
        onDragEnter={drag}
        onDragOver={drag}
        onDragLeave={(event) => {
          if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)))
            setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          pick(Array.from(event.dataTransfer.files));
        }}
      >
        <Upload aria-hidden className="size-icon-lg text-primary" />
        <span className="font-medium">
          {label}
          <span className="font-normal text-muted-foreground pointer-coarse:hidden"> 或拖放至此</span>
        </span>
        <span id={hintId} className="text-caption text-muted-foreground">
          {description ??
            [
              accept || (multiple ? "可选择多个文件" : "单个文件"),
              maxSize !== undefined && "每个不超过 " + formatFileSize(maxSize),
            ]
              .filter(Boolean)
              .join(" · ")}
        </span>
      </button>
      {error && (
        <p role="alert" className="text-caption text-destructive wrap-anywhere">
          {error}
        </p>
      )}
    </div>
  );
}
