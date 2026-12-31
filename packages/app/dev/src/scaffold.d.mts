export const projectTemplates: readonly ["data", "chat"];
export const authoringPaths: readonly string[];
export function renderProject(
  files: Record<string, string>,
  options: {
    name: string;
    displayName: string;
    description?: string;
    icon?: string;
    cover?: string;
  },
): Record<string, string>;
