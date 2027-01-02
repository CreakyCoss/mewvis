// Host integrations are selected by the distribution, never by a package manifest.
export const systemBindings = {
  projectEditor: {
    id: "@mewvis/application-projects",
    namespace: "@mewvis-project/",
    workspaceRequired: (tool: string) => tool !== "app_project_reference",
  },
};

const providers = Object.values(systemBindings);
export function systemProvider(id: string) {
  return providers.find((provider) => id === provider.id);
}
export function reservedNamespace(id: string) {
  return providers.some(({ namespace }) => id.startsWith(namespace));
}
