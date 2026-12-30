import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, LoaderCircle, Pencil, Upload } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import {
  api,
  PROJECT_IMAGE_NAMES,
  type ImageKind,
  type ImagePresets,
  type ProjectImages,
} from "@/api/applications/projects";
import { ApplicationIcon } from "./application-icon";
import { imageTypes, readProjectImage } from "./project-image-file";

const labels = { icon: "图标", cover: "封面" };
type Props = {
  value: ProjectImages;
  current?: ProjectImages;
  onChange(value: ProjectImages): void;
  onReading(reading: boolean): void;
  children: ReactNode;
};

export const ProjectImagePicker = ({ value, current, onChange, onReading, children }: Props) => {
  const [presets, setPresets] = useState<ImagePresets | null>();
  const [open, setOpen] = useState<ImageKind>();
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const icon = useRef<HTMLButtonElement>(null);
  const cover = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let active = true;
    void api
      .imagePresets()
      .then((images) => {
        if (active) setPresets(images);
      })
      .catch(() => {
        if (active) setPresets(null);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  const src = (kind: ImageKind) => {
    const selected = value[kind];
    if (!selected) return current?.[kind];
    return selected.startsWith("data:") ? selected : presets?.[kind][selected];
  };
  const toggle = (kind: ImageKind) => {
    setError("");
    setOpen(open === kind ? undefined : kind);
  };
  const select = (kind: ImageKind, choice: string) => {
    onChange({ ...value, [kind]: choice });
    setOpen(undefined);
    setError("");
    requestAnimationFrame(() => (kind === "icon" ? icon : cover).current?.focus({ preventScroll: true }));
  };
  const upload = async (kind: ImageKind, file: File) => {
    setReading(true);
    onReading(true);
    setError("");
    try {
      select(kind, await readProjectImage(file, kind));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setReading(false);
      onReading(false);
    }
  };
  const active = open && labels[open];
  const thumbnail = (kind: ImageKind) => (
    <button
      ref={kind === "icon" ? icon : cover}
      type="button"
      title={`选择应用${labels[kind]}`}
      aria-label={`选择应用${labels[kind]}`}
      aria-expanded={open === kind}
      className={`relative shrink-0 cursor-pointer outline-offset-4 transition hover:brightness-105 aria-expanded:ring-2 aria-expanded:ring-primary aria-expanded:ring-offset-2 ${kind === "icon" ? "size-12 rounded-xl sm:size-14" : "aspect-[15/8] h-12 rounded-lg bg-muted sm:h-14"}`}
      onClick={() => toggle(kind)}
    >
      {kind === "icon" ? (
        <ApplicationIcon src={src(kind)} className="size-full" />
      ) : (
        src(kind) && <img className="size-full rounded-[inherit] object-cover" alt="" src={src(kind)} />
      )}
      {kind === "icon" ? (
        <span className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full border bg-background shadow-xs">
          <Pencil size={10} />
        </span>
      ) : (
        <span className="absolute right-1 bottom-1 inline-flex h-[18px] items-center gap-1 rounded-full bg-black/50 px-1.5 text-[10px] text-white">
          <Pencil size={9} />
          封面
        </span>
      )}
    </button>
  );
  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex min-w-0 items-end gap-3 sm:gap-4">
        {thumbnail("icon")}
        {children}
        {thumbnail("cover")}
      </div>
      {open && (
        <div role="group" aria-label={`应用${active}`} className="grid gap-2 rounded-xl border bg-muted/35 p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium">选择{active}</span>
            <input
              type="file"
              ref={input}
              hidden
              accept={imageTypes.join(",")}
              aria-label={`上传${active}文件`}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void upload(open, file);
              }}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              loading={reading}
              className="h-7 gap-1.5 px-2 text-xs"
              onClick={() => input.current?.click()}
            >
              <Upload size={13} />
              上传{active}
            </Button>
          </div>
          {presets ? (
            <div className={open === "icon" ? "grid grid-cols-6 gap-1.5" : "grid grid-cols-3 gap-2"}>
              {Object.entries(PROJECT_IMAGE_NAMES[open]).map(([key, name]) => {
                const selected = src(open) === presets[open][key];
                return (
                  <button
                    type="button"
                    key={key}
                    aria-label={name + active}
                    aria-pressed={selected}
                    title={name}
                    className={`relative grid min-w-0 cursor-pointer place-items-center rounded-lg transition hover:bg-accent aria-pressed:ring-2 aria-pressed:ring-primary ${open === "icon" ? "h-10 sm:h-11" : "aspect-[15/8] overflow-hidden"}`}
                    onClick={() => select(open, key)}
                  >
                    {open === "icon" ? (
                      <ApplicationIcon src={presets.icon[key]} className="size-7 sm:size-8" />
                    ) : (
                      <img className="size-full object-cover" alt="" src={presets.cover[key]} />
                    )}
                    {selected && open === "cover" && (
                      <span className="absolute right-1 bottom-1 grid size-4 place-items-center rounded-full bg-primary text-primary-foreground">
                        <Check size={11} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : presets === null ? (
            <p role="alert" className="text-xs text-muted-foreground">
              预设图片加载失败，可直接上传图片。{" "}
              <button
                type="button"
                className="cursor-pointer text-primary underline"
                onClick={() => {
                  setPresets(undefined);
                  setAttempt((n) => n + 1);
                }}
              >
                重试
              </button>
            </p>
          ) : (
            <LoaderCircle aria-label="正在加载预设图片" className="mx-auto size-4 animate-spin" />
          )}
          <p className="text-[11px] leading-4 text-muted-foreground">
            PNG、JPEG、WebP 或 SVG，最大 12 MB，居中裁切为{open === "icon" ? "正方形" : "横向封面"}。
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
};
