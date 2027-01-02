import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createApplication } from "../src/tooling.mjs";

const cli = fileURLToPath(new URL("../src/cli.mjs", import.meta.url));
const guide = (name) => new URL("../authoring/" + name, import.meta.url);

test("all CLI templates create standalone copies of the plugin-dev guides", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mewvis-authoring-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const agents = await readFile(guide("AGENTS.md"), "utf8");
  for (const template of ["data", "chat", "react", "tools"]) {
    const destination = join(root, template);
    execFileSync(
      process.execPath,
      [cli, "create", destination, "--template", template],
      { cwd: root, stdio: "pipe" },
    );
    const path = join(destination, "AGENTS.md");
    const entry = await readFile(path, "utf8");
    assert.equal(entry.replaceAll("](./docs/mewvis/", "](./"), agents);
    for (const name of ["sdk.md", "ui.md"]) {
      assert.ok(entry.includes(`](./docs/mewvis/${name})`));
      assert.equal(
        await readFile(join(destination, "docs/mewvis", name), "utf8"),
        await readFile(guide(name), "utf8"),
      );
    }
    await writeFile(path, "我的项目规范");
    await assert.rejects(
      createApplication({ destination, template }),
      /已经存在/,
    );
    assert.equal(await readFile(path, "utf8"), "我的项目规范");
  }
});
