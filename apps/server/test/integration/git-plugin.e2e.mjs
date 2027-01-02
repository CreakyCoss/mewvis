import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startServer } from "../../dist/server.js";
import { token } from "../support/helpers.mjs";

const setup = async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mewvis-git-"));
  const workspacePath = join(root, "repo");
  await mkdir(workspacePath);
  const server = await startServer({
    port: 0,
    token,
    runtime: { dataDir: join(root, "data") },
  });
  t.after(async () => {
    await server.close();
    await rm(root, { recursive: true, force: true });
  });
  const request = async (command, input) => {
    const res = await fetch(`${server.url}/api/commands/${command}`, {
      method: "POST",
      headers: { authorization: "Bearer " + token },
      body: JSON.stringify({ input }),
    });
    const value = await res.json();
    if (!res.ok)
      throw Object.assign(new Error(JSON.stringify(value)), {
        status: res.status,
        ...value,
      });
    return value;
  };
  const pluginId = "@mewvis/git";
  const call = (action, args, path = workspacePath) =>
    request("invoke_workspace_plugin_action", {
      workspacePath: path,
      pluginId,
      action,
      args,
    });
  const enable = (enabled) =>
    request("configure_plugin", { id: pluginId, enabled });
  const git = (...args) =>
    execFileSync(
      "git",
      ["-c", "user.name=Test", "-c", "user.email=test@local", ...args],
      {
        cwd: workspacePath,
        encoding: "utf8",
      },
    ).trim();
  return { workspacePath, call, git, enable };
};

test("an existing repository keeps history, ignored files and unrelated staging across Git plugin operations", async (t) => {
  const { workspacePath, call, git, enable } = await setup(t);
  const file = join(workspacePath, "chapter.txt");
  const ignored = join(workspacePath, ".gitignore");
  const other = join(workspacePath, "other.txt");
  const index = join(workspacePath, ".git/index");
  git("init", "-b", "main");
  await writeFile(ignored, "other.log\n");
  await writeFile(file, "first\n");
  await writeFile(other, "initial\n");
  git("add", ".");
  git("commit", "-m", "first");
  const first = git("rev-parse", "HEAD");
  const saved = await readFile(index);
  await utimes(file, 1, 1);
  await writeFile(join(workspacePath, "workspace.db-wal"), "local");
  assert.deepEqual((await call("status")).files, []);
  assert.deepEqual(await readFile(index), saved);
  assert.equal(await readFile(ignored, "utf8"), "other.log\n");
  await writeFile(other, "staged\n");
  git("add", "other.txt");
  await writeFile(other, "unstaged\n");
  await writeFile(file, "second\n");
  assert.match(
    (await call("diff", { relativePath: "chapter.txt" })).patch,
    /^-first$/m,
  );
  assert.deepEqual(
    (await call("changes")).map((item) => item.path),
    ["chapter.txt", "other.txt"],
  );
  const lock = join(workspacePath, ".git", "index.lock");
  await writeFile(lock, "");
  await assert.rejects(call("commit", { message: "locked" }), /INDEX_LOCKED/);
  assert.equal(git("rev-parse", "HEAD"), first);
  await rm(lock);
  const { version } = await call("commit", {
    message: "second",
    relativePaths: ["chapter.txt"],
  });
  assert.equal(git("show", "HEAD:other.txt"), "initial");
  assert.equal(git("show", ":other.txt"), "staged");
  assert.equal((await call("versions")).length, 2);
  assert.equal(
    (await call("files", { versionId: version.id }))[0].path,
    "chapter.txt",
  );
  assert.match(
    (
      await call("commitDiff", {
        versionId: version.id,
        relativePath: "chapter.txt",
      })
    ).patch,
    /^\+second$/m,
  );
  await call("createBranch", { branchName: "draft" });
  await writeFile(file, "bad\n");
  await call("discard", { relativePath: "chapter.txt" });
  assert.equal(await readFile(file, "utf8"), "second\n");
  await call("restoreFile", { versionId: first, relativePath: "chapter.txt" });
  assert.equal(await readFile(file, "utf8"), "first\n");
  assert.equal(git("rev-parse", "HEAD"), version.id);
  assert.equal(git("show", ":other.txt"), "staged");
  assert.equal(await readFile(other, "utf8"), "unstaged\n");
  assert.equal(await readFile(ignored, "utf8"), "other.log\n");
  await assert.rejects(call("switchBranch", { branchName: "main" }), {
    status: 409,
  });
  await assert.rejects(call("diff", { relativePath: "../other" }), {
    status: 400,
  });
  await assert.rejects(call("constructor"), { status: 404 });
  await assert.rejects(call("command", { file: "git" }), { status: 404 });
  await enable(false);
  await assert.rejects(call("status"), { status: 403 });
  await assert.rejects(call("changes"), { status: 403 });
  await assert.rejects(call("discard", { relativePath: "chapter.txt" }), {
    status: 403,
  });
  await enable(true);
  assert.equal((await call("status")).currentRef, "draft");
  assert.equal(git("show", ":other.txt"), "staged");
  assert.equal(await readFile(file, "utf8"), "first\n");
});

test("initialization is explicit and single-file restore preserves binary data after deletion", async (t) => {
  const { workspacePath, call, git } = await setup(t);
  assert.equal((await call("status")).isEnabled, false);
  await assert.rejects(readFile(join(workspacePath, ".git", "HEAD")), {
    code: "ENOENT",
  });
  await call("initialize");
  const path = join(workspacePath, "bytes.bin");
  const contents = Buffer.from([0, 255, 128, 65]);
  await writeFile(path, contents);
  await call("commit", { message: "binary" });
  await rm(path);
  const { version } = await call("commit", {
    message: "removed",
    relativePaths: ["bytes.bin"],
  });
  await call("restoreFile", {
    versionId: version.id,
    relativePath: "bytes.bin",
  });
  assert.deepEqual(await readFile(path), contents);
  assert.equal(git("rev-parse", "HEAD"), version.id);
});

test("the packaged plugin runs the entire local workflow without Git on PATH", async (t) => {
  const { workspacePath, call, git } = await setup(t);
  const original = process.env.PATH;
  const file = join(workspacePath, "草稿 [1].txt");
  const relativePath = "草稿 [1].txt";
  let first, second;
  try {
    process.env.PATH = "";
    assert.throws(() => execFileSync("git", ["--version"]), { code: "ENOENT" });
    assert.equal((await call("status")).isEnabled, false);
    const initial = await call("initialize");
    assert.ok(initial.currentRef);
    await writeFile(file, "版本 1\n");
    first = await call("commit", { message: "第一个版本" });
    await call("createBranch", { branchName: "feature/draft" });
    await writeFile(file, "版本 2\n");
    assert.match((await call("diff", { relativePath })).patch, /^\+版本 2$/m);
    second = await call("commit", {
      message: "第二个版本",
      relativePaths: [relativePath],
    });
    assert.equal((await call("versions")).length, 2);
    assert.deepEqual(
      (await call("files", { versionId: second.version.id })).map(
        (f) => f.path,
      ),
      [relativePath],
    );
    await call("switchBranch", { branchName: initial.currentRef });
    assert.equal(await readFile(file, "utf8"), "版本 1\n");
    await call("restoreFile", { versionId: second.version.id, relativePath });
    assert.equal(await readFile(file, "utf8"), "版本 2\n");
    await call("discard", { relativePath });
    assert.equal(await readFile(file, "utf8"), "版本 1\n");
    assert.deepEqual(await call("changes"), []);
  } finally {
    process.env.PATH = original;
  }
  assert.equal(git("rev-parse", "HEAD"), first.version.id);
  assert.equal(git("rev-parse", "feature/draft"), second.version.id);
  assert.equal(git("status", "--porcelain"), "");
  git("fsck", "--full");
});

test("a linked worktree keeps its own index and an ordinary child folder does not inherit the parent repository", async (t) => {
  const { workspacePath, git, call } = await setup(t);
  git("init", "-b", "main");
  await writeFile(join(workspacePath, "a.txt"), "original\n");
  git("add", "a.txt");
  git("commit", "-m", "main");
  const nested = join(workspacePath, "child");
  await mkdir(nested);
  assert.equal((await call("status", {}, nested)).isEnabled, false);
  const linked = join(workspacePath, "..", "linked");
  git("worktree", "add", "-b", "linked", linked);
  const pointer = await readFile(join(linked, ".git"), "utf8");
  assert.match(pointer, /^gitdir: /);
  assert.equal((await call("status", {}, linked)).currentRef, "linked");
  await writeFile(join(linked, "a.txt"), "updated\n");
  await call(
    "commit",
    { message: "linked only", relativePaths: ["a.txt"] },
    linked,
  );
  await assert.rejects(
    call("switchBranch", { branchName: "linked" }),
    /BRANCH_IN_USE/,
  );
  await assert.rejects(
    call("switchBranch", { branchName: "main" }, linked),
    /BRANCH_IN_USE/,
  );
  assert.equal(
    await readFile(join(workspacePath, "a.txt"), "utf8"),
    "original\n",
  );
  assert.equal(await readFile(join(linked, "a.txt"), "utf8"), "updated\n");
  assert.equal(git("show", "linked:a.txt"), "updated");
  assert.equal(git("show", "HEAD:a.txt"), "original");
  assert.equal(git("show", ":a.txt"), "original");
  assert.equal(await readFile(join(linked, ".git"), "utf8"), pointer);
});
