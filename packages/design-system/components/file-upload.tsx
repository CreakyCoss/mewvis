import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { Upload } from "lucide-react";
import { acceptsFile, formatFileSize } from "../lib/files";
import { cn } from "../lib/utils";

type FileUploadProps = {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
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
  id,
  "aria-invalid": invalid,
  "aria-describedby": describedBy,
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
  // A pending form can disable the entire fieldset, including the hidden file input.
  const isDisabled = () => disabled || input.current?.matches(":disabled");
  function pick(files: File[]) {
    if (isDisabled() || !files.length) return;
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
    const blocked = isDisabled();
    event.dataTransfer.dropEffect = blocked ? "none" : "copy";
    setDragging(!blocked);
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
        id={id}
        disabled={disabled}
        aria-label={label}
        aria-invalid={invalid || !!error}
        aria-describedby={[hintId, describedBy, error && hintId + "-error"].filter(Boolean).join(" ")}
        data-dragging={dragging || undefined}
        className="app-control-focus grid min-w-0 cursor-pointer justify-items-center gap-2 rounded-panel border border-dashed bg-surface/50 p-inset text-center text-label wrap-anywhere hover:border-primary hover:bg-primary-subtle/40 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive data-dragging:border-primary data-dragging:bg-primary-subtle"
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
        <p id={hintId + "-error"} role="alert" className="text-caption text-destructive wrap-anywhere">
          {error}
        </p>
      )}
    </div>
  );
}
