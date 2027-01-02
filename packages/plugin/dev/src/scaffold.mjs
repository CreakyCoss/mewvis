// Pure rendering is shared by the CLI and the packaged, offline project editor.
export const projectTemplates = ["data", "chat"];
export const authoringPaths = [
  "AGENTS.md",
  "docs/mewvis/sdk.md",
  "docs/mewvis/ui.md",
];

export function renderProject(
  files,
  { name, displayName, description = "", icon, cover },
) {
  const manifest = JSON.parse(files["package.json"]);
  const identity = {
    ...(icon && { icon }),
    ...(cover && { cover }),
  };
  const fields = Object.entries(identity)
    .map(([key, value]) => key + ": " + JSON.stringify(value) + ",")
    .join("\n    ");
  return {
    ...files,
    "package.json":
      JSON.stringify({ name, description, ...manifest }, null, 2) + "\n",
    "plugin.config.ts": files["plugin.config.ts"].replace(
      /displayName: "[^"]*",/,
      () => "displayName: " + JSON.stringify(displayName) + ",",
    ).replace("app: {}", () => fields ? "app: {\n    " + fields + "\n  }" : "app: {}"),
  };
}
