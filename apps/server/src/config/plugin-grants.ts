// Distribution policy. These grants are independent of package manifests and
// user settings, including when a provider is disabled or unavailable.
type PluginGrant = Readonly<{
  id: string;
  instanceNamespace: string;
  projectBuilds?: boolean;
}>;

export const pluginGrants: readonly PluginGrant[] = [
  {
    id: "@mewvis/application-projects",
    instanceNamespace: "@mewvis-project/",
    projectBuilds: true,
  },
];
