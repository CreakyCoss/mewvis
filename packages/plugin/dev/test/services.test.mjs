import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import test from "node:test";
import { validateApplication, packApplication } from "../src/tooling.mjs";

test("services publishes only declared methods and verifies contracts against actual readers", async (t) => {
  const source = await mkdtemp(join(tmpdir(), "mewvis-public-methods-"));
  t.after(() => rm(source, { recursive: true, force: true }));
  const modules = join(source, "node_modules/@mewvis");
  await mkdir(modules, { recursive: true });
  const require = createRequire(import.meta.url);
  await symlink(
    dirname(require.resolve("@mewvis/plugin-sdk")),
    join(modules, "plugin-sdk"),
    "junction",
  );
  const write = (path, text) => writeFile(join(source, path), text);
  await write(
    "package.json",
    JSON.stringify({ name: "@test/cards", version: "1.0.0", type: "module" }),
  );
  const config = (host, permissions = ["application-data"]) =>
    write(
      "plugin.config.ts",
      "export default " +
        JSON.stringify({ displayName: "Cards", permissions, ...host }),
    );
  await mkdir(join(source, "plugin"));
  const files = {
    entry: "./plugin/index.ts",
    services: "./plugin/services.ts",
  };
  await config(files);
  await write(
    "plugin/index.ts",
    `
    import {defineApplication,provideStorageReaders} from "@mewvis/plugin-sdk";
    export default defineApplication({apply(ctx){
      provideStorageReaders(ctx, () => ["list","private"].map(method => ({
        method:{service:"cards.data",major:1,method},
        read:async()=>({count:2}),
      })));
    }});
  `,
  );
  const service = {
    name: "list_cards",
    label: "Cards",
    description: "List cards",
    audience: ["application"],
    service: "cards.data",
    major: 1,
    method: "list",
    risk: "low",
    input: { type: "object", additionalProperties: false, properties: {} },
    output: {
      type: "object",
      properties: { count: { type: "integer" } },
      additionalProperties: false,
    },
  };
  const publish = (...items) =>
    write(
      "plugin/services.ts",
      `
    import {defineServices} from "@mewvis/plugin-sdk/services";
    export default defineServices(${JSON.stringify(items)});
  `,
    );
  await publish(service);
  const { manifest } = await packApplication({ source, quiet: true });
  assert.deepEqual(manifest.mewvis.services, [service]);
  assert.equal(manifest.mewvis.references, undefined);
  const refs = [{ id: "cards", label: "便签", services: [service.name] }];
  await config({ ...files, references: "./plugin/references.ts" });
  await write("plugin/references.ts", "export default " + JSON.stringify(refs));
  await assert.rejects(validateApplication(source), /宿主对话/);
  await publish({ ...service, audience: ["host-chat"] });
  assert.deepEqual(
    (await packApplication({ source, quiet: true })).manifest.mewvis.references,
    refs,
  );
  await config(files);
  await publish(service, service);
  await assert.rejects(validateApplication(source), /重复/);
  await publish({ ...service, method: "missing" });
  await assert.rejects(validateApplication(source), /唯一.*实现/);
  await publish({ ...service, audience: ["unknown"] });
  await assert.rejects(validateApplication(source), /声明/);
  await publish({ ...service, defaultEnabled: "yes" });
  await assert.rejects(validateApplication(source), /声明/);
  await publish({
    ...service,
    requiresReference: { from: "missing", field: "id" },
  });
  await assert.rejects(validateApplication(source), /引用/);
  await publish(service);
  await config(files, []);
  await assert.rejects(validateApplication(source), /application-data/);
  await config({ services: files.services });
  await assert.rejects(validateApplication(source), /entry/);
  await config({ entry: files.entry });
  assert.equal(
    (await validateApplication(source)).manifest.mewvis.services,
    undefined,
  );
});
