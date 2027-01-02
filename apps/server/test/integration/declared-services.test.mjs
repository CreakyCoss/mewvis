import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { pluginFixture } from "../support/plugin-runtime.mjs";
import { dashboard } from "../../../../packages/plugin/host/test/fixtures/items.mjs";

const schema = {
  type: "object",
  properties: { ref: { type: "string" } },
  required: ["ref"],
  additionalProperties: false,
};
const method = (method, audience) => ({
  service: "cards",
  major: 1,
  method,
  name: "cards_" + method,
  label: method,
  description: "Read card " + method,
  resource: "ref",
  risk: "low",
  audience,
  input: schema,
  output: schema,
});

async function install(root, name, services) {
  const folder = join(root, "apps", name);
  await mkdir(folder);
  await writeFile(
    join(folder, "package.json"),
    JSON.stringify({
      name: "@test/" + name,
      version: "1.0.0",
      mewvis: {
        app: { version: 1, entry: "./index.mjs" },
        defaultEnabled: true,
        permissions: ["application-data"],
        services,
        ...(name === "cards" && {
          references: [
            {
              id: "cards",
              label: "卡片",
              services: services
                .filter((s) => s.audience.includes("host-chat"))
                .map((s) => s.name),
            },
          ],
        }),
      },
    }),
  );
  const methods = services.map(({ service, major, method }) => ({
    service,
    major,
    method,
  }));
  await writeFile(
    join(folder, "index.mjs"),
    `
    export default function cards(ctx) {
      ctx.provide("pluginRead", ${JSON.stringify(methods)}.map(method => ({
        method, async read({ref}, {resource}) {
          if (ref !== resource) throw new Error("Wrong resource");
          return {ref};
        }
      })));
    }`,
  );
}

test("one provider catalog separates application and chat audiences and enforces independent grants", async (t) => {
  const { root, apps, commands } = await pluginFixture(t);
  const chat = method("summary", ["host-chat"]);
  const page = method("details", ["application"]);
  const shared = method("title", ["application", "host-chat"]);
  await install(root, "cards", [chat, page, shared]);
  await install(root, "private", [method("private", ["application"])]);
  await install(root, "broken", [method("invalid", ["unknown"])]);
  await apps.host.stop();

  const catalog = await commands.invoke("list_application_capabilities", {});
  assert.deepEqual(catalog.map((entry) => entry.id).sort(), [
    "@test/cards",
    "@test/private",
  ]);
  const { capabilities } = catalog.find((entry) => entry.id === "@test/cards");
  assert.deepEqual(
    capabilities.map((entry) => entry.audience),
    [chat.audience, page.audience, shared.audience],
  );
  assert.ok(capabilities.every((entry) => !("input" in entry)));
  const select = (id) =>
    apps.chatReferences.submit(
      "chat-a",
      [{ pluginId: id, referenceId: "cards" }],
      (tools) => tools,
    );
  await assert.rejects(select("@test/private"), { code: "PERMISSION_DENIED" });
  const tools = await select("@test/cards");
  assert.deepEqual(
    tools.map((tool) => tool.schema.name),
    [chat.name, shared.name],
  );
  const app = await apps.packages.get("@test/cards");
  const consumers = [
    {
      schemaVersion: 1,
      packageId: dashboard.packageId,
      applicationId: "@test/dashboard",
      contributions: [
        {
          kind: "app",
          localId: dashboard.localId,
          binding: "page",
          requires: [{ service: "cards", major: 1, methods: [shared.method] }],
        },
      ],
    },
  ];
  const signal = new AbortController().signal;
  const title = tools.find((tool) => tool.schema.name === shared.name);
  assert.deepEqual(await title.execute({ ref: "before" }, signal), {
    ref: "before",
  });
  const binding = await apps.declaredServices.connect(app, shared, consumers);
  const board = binding.connect(dashboard);
  const call = (ref) =>
    board.call({ ...binding.ref, requestId: "query", input: { ref } });
  assert.equal((await call("a")).code, "DENIED");
  binding.grant(dashboard, ["a"]);
  assert.deepEqual(await call("a"), { ok: true, value: { ref: "a" } });
  for (const tool of tools)
    assert.deepEqual(await tool.execute({ ref: "b" }, signal), { ref: "b" });
  assert.equal((await call("b")).code, "DENIED");
  await assert.rejects(apps.declaredServices.connect(app, chat, consumers), {
    code: "SERVICE_DENIED",
  });
  await commands.invoke("configure_plugin", {
    input: { id: app.id, enabled: false },
  });
  assert.ok(binding.signal.aborted);
  assert.equal((await call("a")).code, "REVOKED");
  assert.ok(tools.every((tool) => !tool.active()));
});
