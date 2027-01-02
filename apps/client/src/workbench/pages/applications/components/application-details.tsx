import { useState } from "react";
import { Button } from "design-system/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "design-system/components/ui/dialog";
import type { CatalogItem } from "../catalog";
import { ApplicationIcon } from "./application-icon";
import { ApplicationPermissionSummary } from "./permission-summary";
import { ProjectImagesDialog } from "./project-images-dialog";
import { ApplicationCapabilities } from "./application-capabilities";

export const ApplicationDetails = ({ item, onClose }: { item: CatalogItem; onClose(): void }) => {
  const app = item.application;
  const [editingImages, setEditingImages] = useState(false);
  if (editingImages && item.project)
    return <ProjectImagesDialog project={item.project} onClose={() => setEditingImages(false)} onSaved={onClose} />;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-[456px]">
        <DialogHeader>
          <DialogTitle>详情与权限</DialogTitle>
        </DialogHeader>
        <div className="flex min-w-0 items-center gap-3.5">
          <ApplicationIcon src={item.icon} className="size-12" />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-base font-semibold">{item.name}</h3>
            <DialogDescription className="mt-1 text-xs [overflow-wrap:anywhere]">
              {item.description || "暂无描述"}
            </DialogDescription>
          </div>
          {item.project && !item.project.manifest?.headless && !item.error && (
            <Button variant="outline" size="sm" className="shrink-0 text-xs" onClick={() => setEditingImages(true)}>
              更换图标和封面
            </Button>
          )}
        </div>
        <dl className="grid min-w-0 grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 text-[13px] [&_dd]:min-w-0 [&_dd]:select-text [&_dd]:break-all [&_dt]:text-muted-foreground">
          <dt>来源</dt>
          <dd>{item.project ? "本地项目" : app?.source === "bundled" ? "内置应用" : "外部应用"}</dd>
          {item.version && (
            <>
              <dt>运行版本</dt>
              <dd>v{item.version}</dd>
            </>
          )}
          {item.project && (
            <>
              <dt>项目位置</dt>
              <dd>{item.project.directory}</dd>
            </>
          )}
          {app && (
            <>
              <dt>应用 ID</dt>
              <dd>{app.id}</dd>
            </>
          )}
        </dl>
        {item.error && (
          <p className="text-sm break-words text-destructive" role="alert">
            {item.error}
          </p>
        )}
        {!app && item.project?.manifest && (
          <ApplicationPermissionSummary
            permissions={item.project.manifest.permissions}
            agentAccess={item.project.manifest.agentAccess}
          />
        )}
        {app && <ApplicationPermissionSummary permissions={app.permissions} agentAccess={app.agentAccess} />}
        {app && app.enabled && !app.error && !item.error && <ApplicationCapabilities key={app.id} app={app} />}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            完成
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
