import { APP_DISPLAY_NAME, PRODUCT_NAMESPACE } from "@mewvis/product-config";
import type { WorkspaceActions } from "@mewvis/plugin-sdk/workspace";
import { fileURLToPath } from "node:url";

// The executable sits beside the compiled workspace module. Never search PATH.
const engine = fileURLToPath(
  new URL(
    process.platform === "win32" ? "./mewvis-git.exe" : "./mewvis-git",
    import.meta.url,
  ),
);

type Reply = { value: unknown } | { error: { code: string; message: string } };

export const operation =
  (action: string): WorkspaceActions[string] =>
  async (context, args) => {
    const input = JSON.stringify({
      operation: { action, args },
      dataDirectoryName: context.dataDirectoryName,
      authorName: APP_DISPLAY_NAME,
      authorEmail: PRODUCT_NAMESPACE + "@local",
    });
    const env = Object.fromEntries(
      Object.entries(process.env).filter(
        ([key]) => !key.toUpperCase().startsWith("GIT_"),
      ),
    );
    const { stdout } = await context
      .command(engine, [], { input, env })
      .catch((error) => {
        if (error?.code === "COMMAND_UNAVAILABLE")
          throw context.error(
            503,
            "GIT_ENGINE_UNAVAILABLE",
            "无法启动内置版本管理引擎，请检查插件安装是否完整。",
          );
        throw error;
      });
    const result: Reply = JSON.parse(stdout);
    if ("error" in result) {
      const { code, message } = result.error;
      const conflict = [
        "GIT_NOT_INITIALIZED",
        "NO_CHANGES",
        "WORKTREE_DIRTY",
        "BRANCH_IN_USE",
        "INDEX_LOCKED",
      ].includes(code);
      throw context.error(conflict ? 409 : 400, code, message);
    }
    return result.value;
  };
