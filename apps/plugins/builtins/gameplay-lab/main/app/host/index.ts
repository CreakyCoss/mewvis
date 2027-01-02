export { writeClipboardText } from "@mewvis/plugin-sdk/browser";
import { getApplicationDataClient } from "@mewvis/plugin-sdk/data";
import { getApplicationFileClient } from "@mewvis/plugin-sdk/files";
export function connectHost() {
  const { storage, workspaces } = getApplicationDataClient();
  return { storage, workspaces, files: getApplicationFileClient() };
}
