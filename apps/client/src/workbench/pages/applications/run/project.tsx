import { useEffect, useState } from "react";
import { NavLink } from "react-router";
import { Button } from "design-system/components/ui/button";
import { api, type BuildArtifact } from "@/api/applications/projects";
import { useWorkspaceFullscreen, useWorkspaceHeader } from "@/workbench/shell/layout/workspace";
import { useApplicationCatalogStore } from "../catalog-store";
import { ProjectIcon } from "../components/application-icon";
import { Busy, Empty } from "../editor/components";
import { ProjectView } from "../editor/preview";
import "../editor/styles.css";

export default function ProjectRun({ id }: { id: string }) {
  const fullscreen = useWorkspaceFullscreen();
  const header = useWorkspaceHeader();
  const project = useApplicationCatalogStore((state) => state.projects.find((item) => item.id === id));
  const [artifact, setArtifact] = useState<BuildArtifact>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!project) void useApplicationCatalogStore.getState().loadProjects();
    document.getElementById("application-main")?.focus({ preventScroll: true });
  }, [id]);
  const ui = artifact?.manifest.ui;
  useEffect(() => {
    if (ui && ui.layout !== "workspace") return fullscreen?.({ immersive: ui.immersive === true });
  }, [fullscreen, ui]);

  useEffect(
    () =>
      header?.(
        <div className="flex h-full min-w-0 items-center gap-2 px-4">
          {project && <ProjectIcon className="size-6" project={project} />}
          <strong className="truncate text-sm font-medium">{project?.name ?? "应用"}</strong>
        </div>,
      ),
    [header, project],
  );

  useEffect(() => {
    let active = true;
    setError("");
    void api
      .artifact(id, "saved")
      .then((value) => {
        if (!active) return;
        if (!value) setError("项目还没有保存到应用库。");
        else if (value.manifest.publishable) setError("请在项目编辑器中确认并发布此插件。");
        else setArtifact(value);
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      active = false;
    };
  }, [id, retry]);

  return (
    <main id="application-main" tabIndex={-1} className="wk-shell outline-none">
      {error ? (
        <Empty
          title="无法启动应用"
          action={
            <div className="flex gap-2">
              <Button asChild variant="outline">
                <NavLink to="/apps">返回应用</NavLink>
              </Button>
              <Button onClick={() => setRetry((n) => n + 1)}>重试</Button>
            </div>
          }
        >
          {error}
        </Empty>
      ) : artifact ? (
        <ProjectView artifact={artifact} scope="live" />
      ) : (
        <Busy text="正在读取应用…" />
      )}
    </main>
  );
}
