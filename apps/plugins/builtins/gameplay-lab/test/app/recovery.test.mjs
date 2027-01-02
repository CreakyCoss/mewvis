import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { full, fixture } from "../helpers.mjs";
import { createProjectHost } from "../host-fixture.mjs";
const { editor, createRecoveryStore, recoveryQueue, createRepository } = full(
  'export * from "./app/workbench/recovery";export * from "./app/projects/repository"',
);
test("local-recovery · protected assets and unsaved draft survive host restart without changing project", async () => {
  let h = await createProjectHost();
  const connect = () => createRecoveryStore(editor, h.files, h.data.storage);
  const file = fixture("template-project/project.json");
  const bytes = await readFile(
    new URL(
      "../fixtures/template-project/assets/riverbank.webp",
      import.meta.url,
    ),
  );
  const content = {
    ...file,
    assets: [
      { ...file.assets[0], blob: new Blob([bytes], { type: "image/webp" }) },
    ],
  };
  try {
    let store = connect();
    const repo = createRepository(
      editor,
      h.data.workspaces,
      h.files,
      h.data.storage,
    );
    const save = await repo.publish(
      await repo.reserve(h.projectsPath, "原件"),
      content,
    );
    const q = recoveryQueue(store, "example", assert.fail, 1000);
    q.put({
      content: { ...content, name: "未保存的修改" },
      workspaceId: save.workspace.id,
      revision: 4,
      modifiedAt: save.base.modifiedAt,
    });
    await q.flush();
    const root = h.root;
    await h.close(false);
    h = await createProjectHost(root);
    store = connect();
    const after = await store.read("example");
    const res = {
      indexed: (await store.list()).length === 1,
      recovered: after.content.name === "未保存的修改",
      asset: bytes.equals(
        Buffer.from(await after.content.assets[0].blob.arrayBuffer()),
      ),
      originalUnchanged:
        (await h.files.readText(save.workspace.path + "/project.json")) ===
        save.base.raw,
    };
    assert.deepEqual(
      res,
      fixture("app.cases.json").host.find((x) => x.id === "local-recovery")
        .expect,
    );
    await store.discard("example");
    assert.deepEqual(await store.list(), []);
  } finally {
    await h.close();
  }
});
test("recovery protects newer edits through late acknowledgements; discard wins over pending work", async () => {
  const calls = [];
  const q = recoveryQueue(
    {
      async save(id, value) {
        calls.push(value.revision);
      },
      async discard() {
        calls.push("discard");
      },
    },
    "id",
    assert.fail,
  );
  q.put({ revision: 1 });
  q.put({ revision: 2 });
  void q.flush();
  q.put({ revision: 3 });
  await q.clear(1);
  await q.flush();
  assert.deepEqual(calls, [2, 3]);
  q.put({ revision: 4 });
  await q.clear();
  await q.flush();
  assert.deepEqual(calls, [2, 3, "discard"]);
});
