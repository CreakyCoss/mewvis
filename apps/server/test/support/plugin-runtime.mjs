import assert from "node:assert/strict";
import { startHttpServer } from "../../dist/transport/http/server.js";
import * as fs from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { ServerServices } from "../../dist/bootstrap/services.js";
import { registerCommands } from "../../dist/bootstrap/commands.js";
import { runtimeConfig } from "../../dist/config/runtime.js";
import {
  appId,
  dashboard,
  host,
  options,
} from "../../../../packages/plugin/host/test/fixtures/items.mjs";

export async function pluginFixture(t, timeoutMs = 3000, web) {
  const root = await fs.realpath(
    await fs.mkdtemp(join(tmpdir(), "mewvis-reads-")),
  );
  const dir = join(root, "apps/items");
  await fs.mkdir(dir, { recursive: true });
  await fs.mkdir(join(root, "app-host"));
  await fs.copyFile(
    new URL("../../../../packages/plugin/runtime/dist/service.mjs", import.meta.url),
    join(root, "app-host/service.mjs"),
  );
  await fs.copyFile(
    new URL("./fixtures/plugin-items.mjs", import.meta.url),
    join(dir, "index.mjs"),
  );
  const manifest = (name) =>
    JSON.stringify({
      name,
      version: "1.0.0",
      mewvis: {
        app: { version: 1, entry: "./index.mjs" },
        permissions: [],
        defaultEnabled: true,
      },
    });
  await fs.writeFile(join(dir, "package.json"), manifest(appId));
  const other = join(root, "apps/other");
  await fs.mkdir(other);
  await fs.writeFile(join(other, "package.json"), manifest("@test/plain"));
  await fs.writeFile(
    join(other, "index.mjs"),
    "export default function plain() {}",
  );
  const webRoot = join(root, "web");
  if (web) {
    const sdk = new URL(
      "../../../../packages/plugin/sdk/index.js",
      import.meta.url,
    ).href;
    const legacy = `import {defineApplication,defineTool} from ${JSON.stringify(sdk)};
      export default defineApplication({inject:["tools"],apply(ctx){
        ctx.tools.register(defineTool({
          name:"legacy_fixture",description:"Read a local fixture",risk:"low",
          parameters:{type:"object",properties:{}},
          output:{schema:{type:"object"},render:(_args,value)=>[{type:"text",text:JSON.stringify(value)}]},
          execute:async()=>({label:"legacy"})
        }));
      }});`;
    await fs.mkdir(webRoot);
    await fs.writeFile(
      join(webRoot, "index.html"),
      '<meta charset="utf-8"><div id="root"></div><script type="module" src="/fixture.js"></script>',
    );
    await fs.writeFile(join(webRoot, "fixture.js"), web.parent);
    for (const name of ["dashboard", "other", "unregistered"]) {
      const page = join(root, "apps", "page-" + name);
      const pkg = JSON.parse(manifest("@test/" + name));
      pkg.mewvis.ui = { version: 1, kind: "sandbox", entry: "./app-ui.js" };
      await fs.mkdir(page);
      await fs.writeFile(join(page, "package.json"), JSON.stringify(pkg));
      await fs.writeFile(
        join(page, "index.mjs"),
        name === "dashboard" ? legacy : "export default function page() {}",
      );
      await fs.writeFile(join(page, "app-ui.js"), web.child);
    }
  }
  let http;
  const server = new ServerServices(
    runtimeConfig({
      dataDir: join(root, "data"),
      cliPath: join(root, "cli.js"),
    }),
  );
  t.after(async () => {
    try {
      if (http) await http.close();
      else await server.shutdown();
    } finally {
      if (!http) server.dispose();
      await fs.rm(root, { recursive: true, force: true });
    }
  });
  const services = await server.initialize();
  await web?.configure?.(services, root);
  const commands = registerCommands(services);
  if (web) {
    http = await startHttpServer({
      token: "isolated-service-browser-token-00000",
      port: 0,
      webRoot,
      supervisor: server.supervisor,
      commands,
      shutdown: () => server.shutdown(),
      dispose: () => server.dispose(),
    });
  }
  const apps = services.applications;
  const reads = apps.pluginServices;
  const control = await reads.registerRead(options(timeoutMs));
  for (const consumer of [host, dashboard]) control.grant(consumer, ["a"]);
  const mode = (value) => fs.writeFile(join(dir, "mode"), value);
  const marker = async (name) => {
    const end = Date.now() + 5000;
    while (Date.now() < end) {
      const value = await fs.readFile(join(dir, name), "utf8").catch(() => "");
      if (value) return value;
      await delay(10);
    }
    assert.fail("Application Host did not emit " + name);
  };
  return {
    root,
    url: http?.url,
    dir,
    apps,
    commands,
    reads,
    control,
    mode,
    marker,
    board: control.connect(dashboard),
    workbench: control.connect(host),
  };
}
