import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { Plugins } from "../../dist/modules/plugins/service.js";
import { WorkspacePluginActions } from "../../dist/modules/plugins/workspace.js";
import { PluginRegistry } from "../../dist/modules/plugins/registry.js";

test(
  "private workspace actions bind a root, enforce permissions and revoke pending calls on disable",
  { timeout: 8000 },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), "mewvis-private-action-"));
    const bundled = join(root, "bundled"),
      pkg = join(bundled, "test");
    const workspacePath = join(root, "workspace");
    await mkdir(join(pkg, "modules"), { recursive: true });
    await mkdir(workspacePath);
    const id = "test.workspace";
    const registry = new PluginRegistry(join(root, "data", "apps"), bundled);
    const workspace = new WorkspacePluginActions(registry, ".mewvis");
    t.after(async () => {
      await workspace.close();
      await rm(root, { recursive: true, force: true });
    });
    await writeFile(
      join(pkg, "package.json"),
      JSON.stringify({
        name: id,
        version: "1.0.0",
        type: "module",
        mewvis: {
          permissions: ["workspace-files"],
          contributes: {
            id,
            schemaVersion: 1,
            protocolVersion: 1,
            modules: {
              ui: {
                native: true,
                workspace: { actions: true },
                contributions: [
                  {
                    id: "panel",
                    title: "Panel",
                    icon: "chart",
                    type: "sidebar",
                    slot: "session.sidebar",
                    view: { id: "panel" },
                  },
                ],
              },
            },
          },
        },
      }),
    );
    await writeFile(
      join(pkg, "modules/workspace.mjs"),
      `export default {
    run: (ctx) => ctx.command(process.execPath, ["--version"]),
    write: (ctx, input) => ctx.writeText(input.path, "finished"),
    wait: async (ctx) => {
      await ctx.writeText("marker", "pending");
      ctx.signal.throwIfAborted();
      return new Promise((_, reject) =>
        ctx.signal.addEventListener("abort", () => reject(ctx.signal.reason), { once: true }));
    },
  };`,
    );
    const commands = new Plugins(
      registry,
      undefined,
      undefined,
      workspace,
    ).commands();
    const invoke = (action, args) =>
      commands.invoke_workspace_plugin_action({
        pluginId: id,
        workspacePath,
        action,
        args,
      });
    await assert.rejects(invoke("run"), { code: "PERMISSION_DENIED" });
    await assert.rejects(invoke("write", { path: "../other" }), {
      code: "INVALID_ARGUMENT",
    });
    await assert.rejects(invoke("toString"), { code: "NOT_FOUND" });
    const pending = assert.rejects(invoke("wait"), { code: "COMMAND_ABORTED" });
    const marker = join(workspacePath, "marker");
    for (
      let i = 0;
      i < 100 && !(await readFile(marker, "utf8").catch(() => ""));
      i++
    )
      await delay(10);
    assert.equal(await readFile(marker, "utf8"), "pending");
    const queued = assert.rejects(invoke("write", { path: "marker" }), {
      code: "COMMAND_ABORTED",
    });
    await commands.configure_plugin({ id, enabled: false });
    await Promise.all([pending, queued]);
    await assert.rejects(invoke("write", { path: "marker" }), {
      code: "PERMISSION_DENIED",
    });
    assert.equal(await readFile(marker, "utf8"), "pending");
    await commands.configure_plugin({ id, enabled: true });
    await invoke("write", { path: "marker", workspacePath: root });
    assert.equal(await readFile(marker, "utf8"), "finished");
  },
);
