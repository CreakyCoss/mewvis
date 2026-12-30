import type { ApplicationUiApplication } from "@/api/applications";
import type { ProjectImages, ProjectSummary } from "@/api/applications/projects";

export const projectKey = (id: string) => `project:${id}`;
export const editPath = (id: string) => `/apps/projects/${encodeURIComponent(id)}/edit`;
export const runPath = (id: string) => `/apps/${encodeURIComponent(id)}`;

export interface CatalogItem extends ProjectImages {
  id: string;
  name: string;
  description: string;
  version?: string;
  error?: string;
  application?: ApplicationUiApplication;
  project?: ProjectSummary;
}

export const applicationItem = (app: ApplicationUiApplication, images?: ProjectImages): CatalogItem => ({
  id: app.id,
  name: app.name,
  description: app.description,
  version: app.version,
  application: app,
  error: app.error || undefined,
  icon: app.icon ? images?.icon : undefined,
  cover: app.cover ? images?.cover : undefined,
});

export const projectItem = (project: ProjectSummary, images?: ProjectImages): CatalogItem => ({
  id: projectKey(project.id),
  name: project.name,
  description: project.description,
  project,
  icon: project.icon ? images?.icon : undefined,
  cover: project.cover ? images?.cover : undefined,
  version: project.savedVersionId ? String(project.version) : undefined,
  error: project.error,
});

export const matchesQuery = (item: Pick<CatalogItem, "name" | "description" | "project">, query: string) =>
  !query || [item.name, item.description, item.project?.directory].some((text) => text?.toLowerCase().includes(query));
