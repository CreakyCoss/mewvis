import assert from "node:assert/strict";
import test from "node:test";
import { openProfile } from "../dist/connections.js";
import { browserStorage } from "../dist/standalone/environment.js";
import { createServiceSDK } from "@mewvis/knowledge-service";
const profile = { id: "one", name: "Team", provider: "mock", config: {} };
test("the page releases borrowed clients only through the host callback, even on setup failure", async () => {
  const sdk = createServiceSDK();
  const client = await sdk.connect({ provider: "mock", config: {} });
  let releases = 0;
  const shared = await openProfile(sdk, profile, async (p) => ({
    client,
    release: () => {
      assert.equal(p.id, "one");
      releases++;
    },
  }));
  await Promise.all([shared.release(), shared.release()]);
  assert.equal(releases, 1);
  const borrowed = await openProfile(sdk, profile, async () => ({ client }));
  await borrowed.release();
  await client.service.describe();
  await client.close();
  await assert.rejects(
    openProfile(sdk, profile, async () => ({
      client,
      release: () => {
        releases++;
      },
    })),
  );
  assert.equal(releases, 2);
  const own = await openProfile(sdk, profile);
  await own.release();
  await assert.rejects(own.client.service.describe());
});
test("standalone storage omits secrets on disk and discards them on reload", async () => {
  const providers = createServiceSDK().listProviders();
  let value = null;
  const disk = {
    getItem: () => value,
    setItem: (_, v) => {
      value = v;
    },
  };
  const storage = browserStorage(disk, providers);
  const config = {
    endpoint: "https://example.org/api/v1",
    baseId: "orchid",
    apiKey: "hidden",
  };
  await storage.save({ ...profile, provider: "weknora", config });
  assert.equal((await storage.list())[1].config.apiKey, "hidden");
  assert.doesNotMatch(value, /hidden|apiKey/);
  const reloaded = browserStorage(disk, providers);
  const list = await reloaded.list();
  assert.equal(list[0].readOnly, true);
  assert.equal(list[1].config.apiKey, undefined);
  assert.equal(list[1].config.baseId, "orchid");
  await reloaded.remove(profile.id);
  assert.equal((await reloaded.list()).length, 1);
});
