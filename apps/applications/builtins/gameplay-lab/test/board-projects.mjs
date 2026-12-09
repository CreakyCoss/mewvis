import test from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { f } from "./helpers/domain.mjs";
import { boardGame } from "./helpers/board-game.mjs";
import { boardPlan } from "./helpers/board-experiment.mjs";
import { createProjectHost } from "./host-fixture.mjs";
const create = async (host, repo, name = "自己的棋盘") => {
  const project = await repo.create({
    name,
    parent: host.projectsPath,
    gameType: "board",
    direction: "board-economy",
  });
  assert.deepEqual(project.model.tiles, []);
  boardGame(project.model);
  await repo.saveProject(project);
  return project;
};

test("blank board content, named versions, frozen purchase decisions and completed games survive production restart", async (t) => {
  let host = await createProjectHost();
  t.after(() => host.close());
  let repo = f.createProjectRepository(host.data, host.files),
    p = await create(host, repo);
  assert.deepEqual(f.projectReadiness(p), []);
  assert.equal(p.model.format, "gameplay-board-economy-v1");
  assert.equal(p.gameType, "board");
  p.versions.push({
    id: "original",
    name: "原始棋局",
    createdAt: p.createdAt,
    gameType: p.gameType,
    direction: p.direction,
    simulator: structuredClone(p.simulator),
    brief: structuredClone(p.brief),
    model: structuredClone(p.model),
  });
  await repo.saveProject(p);
  let history = f.createBoardHistory(host.data, host.files),
    r = f.newBoardRecord(p.id, p.model, 42);
  r = f.advanceBoardRecord(r, { type: "roll", player: 0 });
  assert.equal(r.final.phase, "purchase");
  await history.save(p, r);
  Object.assign(p.model.rules, { initialCash: 1000, salary: 100 });
  p.model.tiles[1].rent = 1;
  await repo.saveProject(p);
  const root = host.root;
  await host.close(false);
  host = await createProjectHost(root);
  repo = f.createProjectRepository(host.data, host.files);
  history = f.createBoardHistory(host.data, host.files);
  p = (await repo.list()).projects[0];
  assert.equal(p.model.rules.initialCash, 1000);
  assert.equal(p.versions[0].model.tiles[1].rent, 30);
  const loaded = await history.list(p);
  assert.deepEqual(loaded.errors, []);
  assert.deepEqual(loaded.records, [r]);
  r = f.advanceBoardRecord(loaded.records[0], { type: "buy", player: 0 });
  await history.save(p, r);
  r = f.advanceBoardRecord(r, { type: "roll", player: 1 }, "basic");
  await history.save(p, r);
  assert.equal(r.final.outcome.winner, 0);
  assert.equal(r.final.players[0].cash, 35);
  assert.equal(r.model.tiles[1].rent, 30);
  assert.equal(f.newBoardRecord(p.id, p.model).final.players[0].cash, 1000);
  assert.equal(f.boardReplay(r, 1).phase, "purchase");
  assert.equal(f.boardReplay(r, 2).owners.dock, 0);
  assert.deepEqual((await history.list(p)).records, [r]);
  p.model = structuredClone(p.versions[0].model);
  await repo.saveProject(p);
  assert.equal((await repo.reload(p)).model.rules.initialCash, 20);
});

test("board projects coexist with existing types and reject incompatible versions, examples and presets before mutation", async (t) => {
  const host = await createProjectHost();
  t.after(() => host.close());
  const repo = f.createProjectRepository(host.data, host.files),
    p = await create(host, repo);
  for (const direction of [
    "card-scoring",
    "resource-development",
    "branching-story",
    "doudizhu",
  ])
    await repo.create({
      name: direction,
      parent: host.projectsPath,
      direction,
    });
  const all = await repo.list();
  assert.deepEqual(all.errors, []);
  assert.deepEqual(all.incompatible, []);
  assert.equal(all.projects.length, 5);
  const before = await readFile(join(p.path, "design.json"), "utf8"),
    dirs = await readdir(host.projectsPath);
  await assert.rejects(repo.reset(p, "combination"), /不能应用/);
  await assert.rejects(
    repo.create({
      name: "错误示例",
      parent: host.projectsPath,
      gameType: "board",
      direction: "board-economy",
      exampleId: "combination",
    }),
    /不兼容/,
  );
  await assert.rejects(
    repo.create({
      name: "错误预设",
      parent: host.projectsPath,
      direction: "board-economy",
      presetId: "paired-scoring",
    }),
    /不兼容/,
  );
  assert.deepEqual(await readdir(host.projectsPath), dirs);
  assert.equal(await readFile(join(p.path, "design.json"), "utf8"), before);
  const bad = structuredClone(p);
  bad.versions.push({
    id: "card",
    name: "错误版本",
    createdAt: p.createdAt,
    gameType: "card",
    direction: "card-scoring",
    simulator: f.cardSimulator,
    brief: bad.brief,
    model: f.createFrameworkModel("card-scoring", "卡牌"),
  });
  assert.throws(() => f.designProjectDocuments(bad));
  assert.equal(await readFile(join(p.path, "design.json"), "utf8"), before);
});

test("failed board writes do not spend money, publish a roll or change the next seeded result", async (t) => {
  const host = await createProjectHost();
  t.after(() => host.close());
  const repo = f.createProjectRepository(host.data, host.files),
    p = await create(host, repo),
    history = f.createBoardHistory(host.data, host.files);
  const r = f.newBoardRecord(p.id, p.model),
    before = structuredClone(r);
  await history.save(p, r);
  const next = f.advanceBoardRecord(r, { type: "roll", player: 0 });
  const failing = f.createBoardHistory(host.data, {
    ...host.files,
    writeText: async () => {
      throw new Error("disk unavailable");
    },
  });
  await assert.rejects(failing.save(p, next), /disk unavailable/);
  assert.deepEqual(r, before);
  assert.deepEqual((await history.list(p)).records, [r]);
  assert.deepEqual(
    f.advanceBoardRecord(r, { type: "roll", player: 0 }).final,
    next.final,
  );
});

test("board histories protect external edits and preserve tampered snapshots until explicitly removed", async (t) => {
  const host = await createProjectHost();
  t.after(() => host.close());
  const repo = f.createProjectRepository(host.data, host.files),
    p = await create(host, repo),
    history = f.createBoardHistory(host.data, host.files);
  let r = f.newBoardRecord(p.id, p.model);
  await history.save(p, r);
  const path = join(p.path, "runs", r.id + ".json"),
    external = JSON.parse(await readFile(path, "utf8"));
  external.updatedAt = "2020-01-01T00:00:00.000Z";
  await writeFile(path, JSON.stringify(external));
  const next = f.advanceBoardRecord(r, { type: "roll", player: 0 });
  await assert.rejects(history.save(p, next), /外部修改/);
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")), external);
  const fresh = (await history.list(p)).records[0];
  r = f.advanceBoardRecord(fresh, { type: "roll", player: 0 });
  await history.save(p, r);
  const corrupt = JSON.parse(await readFile(path, "utf8"));
  corrupt.final.owners.dock = 1;
  await writeFile(path, JSON.stringify(corrupt));
  const loaded = await history.list(p);
  assert.equal(loaded.records.length, 0);
  assert.equal(loaded.incompatible.length, 1);
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")), corrupt);
});

test("externally changed board files cannot be overwritten by the open project", async (t) => {
  const host = await createProjectHost();
  t.after(() => host.close());
  const repo = f.createProjectRepository(host.data, host.files),
    p = await create(host, repo);
  const path = join(p.path, "design.json");
  const unsupported = JSON.parse(await readFile(path, "utf8"));
  unsupported.rulesVersion++;
  const text = JSON.stringify(unsupported);
  await writeFile(path, text);
  p.model.name = "外部修改前打开的方案";
  await assert.rejects(repo.saveProject(p), /外部修改/);
  await assert.rejects(repo.reload(p), /规则版本/);
  await assert.rejects(repo.saveProject(p), /重新打开/);
  assert.equal(await readFile(path, "utf8"), text);
  assert.equal((await repo.list()).incompatible.length, 1);
});

test("a copied harbor preset and its export share the standalone design contract", async (t) => {
  const host = await createProjectHost();
  t.after(() => host.close());
  const repo = f.createProjectRepository(host.data, host.files);
  const baseline = f.createBoardBaseline();
  const p = await repo.create({
    name: "自己的港湾",
    parent: host.projectsPath,
    exampleId: "harbor",
  });
  const metadata = JSON.parse(
    await readFile(join(p.path, "project.json"), "utf8"),
  );
  assert.equal(metadata.presetId, "harbor");
  assert.equal(metadata.designId, p.model.id);
  assert.deepEqual(p.model.tiles, baseline.tiles);
  p.model.tiles.find(({ type }) => type === "property").rent = 63;
  await repo.saveProject(p);

  const file = await f.exportProjectDesign(p, host.files);
  const exported = await readFile(file, "utf8");
  assert.equal(exported, await readFile(join(p.path, "design.json"), "utf8"));
  const standalone = f.parseDesignDocument(JSON.parse(exported));
  assert.deepEqual(standalone.model, (await repo.reload(p)).model);
  assert.deepEqual(f.createBoardBaseline(), baseline);
  assert.equal(
    f
      .newBoardSession(standalone.model)
      .model.tiles.find(({ type }) => type === "property").rent,
    63,
  );
});

test("board experiment checkpoints survive restart, freeze edited rules, resume missing cells and stay out of ordinary runs", async (t) => {
  let host = await createProjectHost();
  t.after(() => host.close());
  let repo = f.createProjectRepository(host.data, host.files),
    p = await create(host, repo);
  let history = f.createBoardExperimentHistory(host.data, host.files);
  let e = f.newBoardExperiment(p.id, boardPlan());
  await history.save(p, e);
  e = f.appendBoardSample(e, f.nextBoardSample(e));
  await history.save(p, e);
  const path = join(p.path, "experiments", e.id + ".json"),
    bytes = await readFile(path, "utf8");
  p.model.tiles[1].rent = 999;
  await repo.saveProject(p);
  const root = host.root;
  await host.close(false);
  host = await createProjectHost(root);
  repo = f.createProjectRepository(host.data, host.files);
  p = (await repo.list()).projects[0];
  history = f.createBoardExperimentHistory(host.data, host.files);
  const loaded = await history.list(p);
  assert.deepEqual(loaded.errors, []);
  assert.equal(loaded.records[0].status, "interrupted");
  assert.equal(loaded.records[0].variants[0].model.tiles[1].rent, 30);
  assert.equal(await readFile(path, "utf8"), bytes);
  e = await f.runBoardExperimentBatch(
    { ...loaded.records[0], status: "running" },
    {
      persist: (x) => history.save(p, x),
      changed: () => {},
      cancelled: () => false,
      yieldTask: async () => {},
    },
  );
  assert.equal(e.status, "completed");
  assert.equal(e.samples.length, 8);
  assert.equal(
    new Set(e.samples.map((s) => s.index + ":" + s.variant)).size,
    8,
  );
  assert.equal((await history.list(p)).records[0].status, "completed");
  assert.deepEqual(
    (await f.createBoardHistory(host.data, host.files).list(p)).records,
    [],
  );
  assert.deepEqual(
    (await f.createBoardHistory(host.data, host.files).list(p)).incompatible,
    [],
  );
});

test("failed board experiment checkpoints preserve disk and published progress for a clean resume", async (t) => {
  const host = await createProjectHost();
  t.after(() => host.close());
  const repo = f.createProjectRepository(host.data, host.files),
    p = await create(host, repo),
    history = f.createBoardExperimentHistory(host.data, host.files);
  const e = f.newBoardExperiment(p.id, boardPlan());
  await history.save(p, e);
  const next = f.appendBoardSample(e, f.nextBoardSample(e));
  const failing = f.createBoardExperimentHistory(host.data, {
    ...host.files,
    writeText: async () => {
      throw new Error("disk unavailable");
    },
  });
  const published = [];
  await assert.rejects(
    f.runBoardExperimentBatch(e, {
      persist: (x) => failing.save(p, x),
      changed: (x) => published.push(x),
      cancelled: () => false,
      yieldTask: async () => {},
    }),
    /disk unavailable/,
  );
  assert.deepEqual(published, []);
  assert.equal((await history.list(p)).records[0].samples.length, 0);
  await history.save(p, next);
  assert.deepEqual((await history.list(p)).records[0].samples, next.samples);
});

test("board experiments protect external edits and reject modified frozen samples even after warming verification cache", async (t) => {
  const host = await createProjectHost();
  t.after(() => host.close());
  const repo = f.createProjectRepository(host.data, host.files),
    p = await create(host, repo),
    history = f.createBoardExperimentHistory(host.data, host.files);
  let e = f.newBoardExperiment(p.id, boardPlan());
  e = f.appendBoardSample(e, f.nextBoardSample(e));
  await history.save(p, e);
  const path = join(p.path, "experiments", e.id + ".json"),
    external = structuredClone(e);
  external.updatedAt = "2020-01-01T00:00:00.000Z";
  await writeFile(path, JSON.stringify(external));
  await assert.rejects(
    history.save(p, f.appendBoardSample(e, f.nextBoardSample(e))),
    /外部修改/,
  );
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")), external);
  const valid = (await history.list(p)).records[0];
  await history.save(p, { ...valid, status: "running" });
  const tampered = JSON.parse(await readFile(path, "utf8"));
  tampered.samples[0].final.players[0].cash++;
  await writeFile(path, JSON.stringify(tampered));
  const result = await history.list(p);
  assert.equal(result.records.length, 0);
  assert.equal(result.incompatible.length, 1);
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")), tampered);
  await assert.rejects(
    history.save(p, { ...valid, status: "running" }),
    (error) =>
      error.code === "FILE_ALREADY_EXISTS" ||
      /外部修改|目标文件已存在/.test(error.message),
  );
  await history.removeIncompatible(p, result.incompatible[0].id);
  assert.deepEqual((await history.list(p)).incompatible, []);
});

test("rent scans coexist with ordinary experiments, survive restart and resume frozen rules through production files", async (t) => {
  let host = await createProjectHost();
  t.after(() => host.close());
  let repo = f.createProjectRepository(host.data, host.files),
    p = await create(host, repo),
    history = f.createBoardExperimentHistory(host.data, host.files);
  const ordinary = f.newBoardExperiment(p.id, boardPlan(false, 1));
  await history.save(p, ordinary);
  let e = f.newBoardExperiment(
    p.id,
    f.createBoardRentScanPlan(
      {
        id: "baseline",
        name: "原规则",
        source: { kind: "draft" },
        model: p.model,
      },
      { kind: "rent-multiplier", start: 50, end: 150, step: 50 },
      42,
      2,
    ),
  );
  await history.save(p, e);
  for (let i = 0; i < 2; i++) {
    e = f.appendBoardSample(e, f.nextBoardSample(e));
    await history.save(p, e);
  }
  const originalSamples = structuredClone(e.samples),
    path = join(p.path, "experiments", e.id + ".json"),
    bytes = await readFile(path, "utf8");
  p.model.rules.initialCash = 999;
  p.model.tiles[1].rent = 2;
  await repo.saveProject(p);
  const root = host.root;
  await host.close(false);
  host = await createProjectHost(root);
  repo = f.createProjectRepository(host.data, host.files);
  p = (await repo.list()).projects[0];
  history = f.createBoardExperimentHistory(host.data, host.files);
  const loaded = await history.list(p);
  assert.deepEqual(loaded.errors, []);
  assert.deepEqual(loaded.incompatible, []);
  assert.equal(loaded.records.length, 2);
  e = loaded.records.find((record) => record.scan);
  assert.equal(e.status, "interrupted");
  assert.equal(e.variants[0].model.rules.initialCash, 20);
  assert.equal(e.variants[0].model.tiles[1].rent, 30);
  assert.equal(await readFile(path, "utf8"), bytes);
  e = await f.runBoardExperimentBatch(
    { ...e, status: "running" },
    {
      persist: (next) => history.save(p, next),
      changed: () => {},
      cancelled: () => false,
      yieldTask: async () => {},
    },
  );
  assert.equal(e.samples.length, 6);
  assert.deepEqual(e.samples.slice(0, 2), originalSamples);
  assert.equal(
    new Set(e.samples.map((s) => `${s.variant}:${s.index}`)).size,
    6,
  );
  const sample = e.samples.find((s) => s.variant === "rent-50"),
    replay = f.boardSampleRecord(e, sample);
  assert.deepEqual(f.parseBoardRecord(replay, p.id), replay);
  assert.equal(replay.model.tiles[1].rent, 15);
  assert.deepEqual(
    (await f.createBoardHistory(host.data, host.files).list(p)).records,
    [],
  );
  const corrupt = structuredClone(e);
  corrupt.variants[1].model.tiles[1].price++;
  await writeFile(path, JSON.stringify(corrupt));
  const rejected = await history.list(p);
  assert.equal(rejected.records.length, 1);
  assert.equal(rejected.records[0].id, ordinary.id);
  assert.equal(rejected.incompatible.length, 1);
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")), corrupt);
});
