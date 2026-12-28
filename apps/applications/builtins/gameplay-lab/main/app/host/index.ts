export { writeClipboardText } from "@mewvis/app-sdk/browser";
import { getApplicationDataClient } from "@mewvis/app-sdk/data";
import { getApplicationFileClient } from "@mewvis/app-sdk/files";
export function connectHost() {
  const { storage, workspaces } = getApplicationDataClient();
  return { storage, workspaces, files: getApplicationFileClient() };
}
