import { Blocks } from "lucide-react";
import { useEffect, useState } from "react";
import type { ProjectDetail, ProjectSummary } from "@/api/applications/projects";
import { projectKey } from "../catalog";
import { useApplicationCatalogStore } from "../catalog-store";
import { cn } from "design-system/lib/utils";

export const ApplicationIcon = ({ src, className }: { src?: string; className?: string }) => {
  const [failed, setFailed] = useState<string>();
  return (
    <span className={cn("launcher-icon", className)} aria-hidden="true">
      {src && src !== failed ? <img alt="" draggable={false} src={src} onError={() => setFailed(src)} /> : <Blocks />}
    </span>
  );
};

export const ProjectIcon = ({
  project,
  className,
}: {
  project: ProjectDetail | ProjectSummary;
  className?: string;
}) => {
  const src = useApplicationCatalogStore((state) => state.images[projectKey(project.id)]?.icon);
  useEffect(() => {
    useApplicationCatalogStore.getState().loadImages(project);
  }, [project]);
  return <ApplicationIcon src={project.icon ? src : undefined} className={className} />;
};
