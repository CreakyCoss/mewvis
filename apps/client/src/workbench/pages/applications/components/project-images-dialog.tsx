import { useEffect, useState } from "react";
import { Button } from "design-system/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "design-system/components/ui/dialog";
import { api, type ProjectDetail, type ProjectImages, type ProjectSummary } from "@/api/applications/projects";
import { projectKey } from "../catalog";
import { useApplicationCatalogStore } from "../catalog-store";
import { ProjectImagePicker } from "./project-image-picker";

type Props = {
  project: ProjectSummary | ProjectDetail;
  onClose(): void;
  onSaved(images: ProjectImages): void;
};

export const ProjectImagesDialog = ({ project, onClose, onSaved }: Props) => {
  const [value, setValue] = useState<ProjectImages>({});
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const current = useApplicationCatalogStore((state) => state.images[projectKey(project.id)]);
  const busy = saving || reading;
  useEffect(() => {
    useApplicationCatalogStore.getState().loadImages(project, true);
  }, [project]);
  const save = async () => {
    if (busy) return;
    setSaving(true);
    setError("");
    try {
      const refs = await api.updateImages(project.id, value);
      const store = useApplicationCatalogStore.getState();
      store.updateImages(project.id, refs);
      store.loadImages({ ...project, ...refs }, true);
      onSaved(refs);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-[456px]">
        <DialogHeader>
          <DialogTitle>图标和封面</DialogTitle>
          <DialogDescription className="sr-only">
            选择预设或上传图片。保存后，图片会写入项目的 assets 文件夹。
          </DialogDescription>
        </DialogHeader>
        <fieldset disabled={busy} className="min-w-0">
          <ProjectImagePicker
            current={current}
            value={value}
            onChange={(next) => {
              setValue(next);
              setError("");
            }}
            onReading={setReading}
          >
            <div className="flex h-12 min-w-0 flex-1 flex-col justify-center gap-0.5 sm:h-14">
              <strong className="truncate text-sm font-medium">{project.name}</strong>
              <span className="text-xs text-muted-foreground">点击图片更换</span>
            </div>
          </ProjectImagePicker>
        </fieldset>
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            取消
          </Button>
          <Button disabled={busy || (!value.icon && !value.cover)} loading={saving} onClick={() => void save()}>
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
