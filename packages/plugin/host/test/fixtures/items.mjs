import { z } from "zod";
import { defineReadMethod } from "@mewvis/plugin-contracts";
import { planPluginBindings } from "@mewvis/plugin-host";

export const appId = "@test/items";
export const provider = { packageId: "app/" + appId, localId: "items" };
export const ref = { service: "fixture.items", major: 1, method: "read" };
const dependency = { service: ref.service, major: ref.major, methods: [ref.method] };
const client = (id) => ({
  packageId: id,
  localId: "panel",
  installationId: id + "-install",
  scope: "local/session-one",
});
export const host = client("workbench");
export const dashboard = client("dashboard");
export const stranger = client("other");
export const request = (resource = "a", requestId = "r1") => ({ ...ref, requestId, input: { ref: resource } });
export const item = { ok: true, value: { ref: "a", title: "甲" } };
export const options = (timeoutMs = 2000) => ({
  provider,
  method: defineReadMethod(ref, {
    input: z.strictObject({ ref: z.string().min(1) }),
    output: z.strictObject({ ref: z.string(), title: z.string() }),
    limits: { maxInputBytes: 64, maxOutputBytes: 128, timeoutMs },
  }),
  catalog: planPluginBindings(
    [
      {
        schemaVersion: 1,
        packageId: provider.packageId,
        applicationId: appId,
        contributions: [{ kind: "service", localId: provider.localId, binding: "items", ...dependency }],
      },
      {
        schemaVersion: 1,
        packageId: host.packageId,
        contributions: [
          { kind: "view", localId: host.localId, binding: "test-ui", slot: "session.sidebar", requires: [dependency] },
        ],
      },
      ...[dashboard, stranger].map(({ packageId, localId }) => ({
        schemaVersion: 1,
        packageId,
        applicationId: "@test/" + packageId,
        contributions: [{ kind: "app", localId, binding: "test-ui", requires: [dependency] }],
      })),
    ],
    [ref],
  ),
  resource: (input) => input.ref,
  matches: (input, value) => value.ref === input.ref,
});
