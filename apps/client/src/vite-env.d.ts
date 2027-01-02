/// <reference types="vite/client" />

declare module "virtual:mewvis-native-plugins" {
  const plugins: readonly {
    packageId: string;
    ui: import("@mewvis/plugin-sdk/workspace").NativeWorkspaceUI;
  }[];
  export default plugins;
}
