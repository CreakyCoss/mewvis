import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";
import { planPluginBindings } from "@mewvis/plugin-host";

const read = (file) => readFileSync(new URL("../../../../apps/" + file, import.meta.url), "utf8");
const json = (file) => JSON.parse(read(file));

import {parseConfig} from "../../dev/src/config-source.mjs";
test("all builtin plugin identities and capabilities resolve without loading their code", () => {
  const descriptors = json("plugins/registry.json").plugins.map((folder) => {
    const root="plugins/builtins/"+folder;
    const pkg=json(root+"/package.json");
    const {config}=parseConfig(ts,read(root+"/plugin.config.ts"));
    assert.equal(pkg.mewvis,undefined);
    return {
      schemaVersion:1, packageId:pkg.name,applicationId:pkg.name, extensionId:config.contributes?.id,
      category: config.category,
      contributions:[
        ...(config.app?[{kind:"app",localId:"page",binding:"page"}]:[]),
        ...(config.contributes?.modules.ui?.contributions??[]).map(({id,slot})=>({localId:id,kind:"view",slot,binding:"slot"})),
      ],
    };
  });
  const {packages, contributions}=planPluginBindings(descriptors,[]);
  assert.equal(packages.length,descriptors.length);
  assert.equal(packages.filter(p=>p.contributions.some(c=>c.kind==="app")).length,11);
  assert.ok(contributions.every((entry) => !entry.blocked && entry.bindings.length === 0));
  assert.deepEqual(packages.find((p) => p.applicationId === "@mewvis/application-projects").contributions, []);
  assert.deepEqual(
    packages.find((p) => p.applicationId === "@mewvis/rss-reader").contributions.map((c) => c.kind),
    ["app"],
  );
  const slots = (id) => packages.find((p) => p.extensionId === id).contributions.map((c) => c.slot);
  assert.ok(slots("mewvis.collaboration").includes("session.composer-status"));
  assert.ok(slots("mewvis.decisions").includes("plugin.settings"));
  assert.deepEqual(slots("mewvis.git"), ["session.sidebar"]);
  assert.ok(slots("mewvis.session-ledger").includes("session.header-actions"));
});
