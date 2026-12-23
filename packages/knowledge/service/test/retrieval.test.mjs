import assert from "node:assert/strict";
import test from "node:test";
import { fixture, importText } from "./helpers.mjs";

test("Chinese questions need more than a shared character or incidental word", async (t) => {
  const { service } = await fixture(t);
  const base = await service.bases.create({ name: "团队" });
  await importText(service, base, [
    {
      title: "差旅报销",
      text: "员工出差后，凭交通发票和住宿凭证提交报销申请。",
    },
    { title: "发布规范", text: "每次发布前，测试人员必须完成回归检查。" },
    { title: "登录指南", text: "登录时提示账号异常，请先检查本机时间。" },
    { title: "员工手册", text: "年假天数根据入职日期计算。" },
  ]);
  const cases = [
    ["今天天气怎么样", []],
    ["明天会下雨吗", []],
    ["电脑怎么开机", []],
    ["你好", []],
    ["如何报销差旅费", ["差旅报销"]],
    ["员工怎么申请年假", ["员工手册"]],
    ["我想问一下年假有几天？", ["员工手册"]],
    ["登录时账号异常怎么办", ["登录指南"]],
    ["申请", ["差旅报销"]],
    ["假", ["员工手册"]],
  ];
  for (const [query, titles] of cases) {
    const result = await service.search({ knowledgeBaseIds: [base.id], query });
    assert.deepEqual(
      result.hits.map((hit) => hit.title),
      titles,
      query,
    );
    assert.equal(result.diagnostics.status, "complete");
  }
});

test("single letters, identifiers and mixed language titles keep exact lookup", async (t) => {
  const { service } = await fixture(t);
  const base = await service.bases.create({ name: "Operations" });
  await importText(service, base, [
    { title: "API_v2 部署", text: "环境 A 的服务端口是 4318。" },
    { title: "Operations", text: "Check the API_v20 host." },
  ]);
  for (const query of ["Ａ", "４３１８", "api_V2", "如何部署 API_v2？"]) {
    const result = await service.search({
      knowledgeBaseIds: [base.id],
      query,
      mode: "keyword",
    });
    assert.deepEqual(
      result.hits.map((hit) => hit.title),
      ["API_v2 部署"],
      query,
    );
  }
});

test("apply a model-specific cosine floor before fusion, without suppressing independent lexical evidence", async (t) => {
  const embedding = {
    signature: "fixture-vectors",
    dimensions: 2,
    async embed(input, { purpose }) {
      return input.map(({ text }) => {
        if (purpose === "document") return [1, 0];
        if (text === "synonym") return [0.8, 0.6];
        if (text === "opposite") return [-1, 0];
        if (text === "weak") return [0.1, 1];
        return [0, 1];
      });
    },
  };
  const f = await fixture(t, { embedding });
  const base = await f.service.bases.create({ name: "test" });
  await importText(f.service, base, [{ title: "handbook", text: "archive" }]);
  const hits = async (query, mode) =>
    (await f.service.search({ knowledgeBaseIds: [base.id], query, mode })).hits;
  for (const mode of ["vector", "hybrid", "auto"]) {
    assert.deepEqual(await hits("weak", mode), []);
    assert.deepEqual(await hits("opposite", mode), []);
    assert.deepEqual(await hits("unrelated", mode), []);
    assert.equal((await hits("synonym", mode)).length, 1);
  }
  assert.equal((await hits("archive", "auto"))[0].score.kind, "relevance");
  await f.reopen({ embedding: { ...embedding, minSimilarity: 0.9 } });
  assert.deepEqual(await hits("synonym", "vector"), []);
  assert.equal((await hits("archive", "hybrid")).length, 1);
});

test("overlapping passages keep the top original span and distinct context", async (t) => {
  const { service } = await fixture(t, { chunkSize: 10, chunkOverlap: 8 });
  const base = await service.bases.create({ name: "docs" });
  await importText(service, base, [
    { title: "alphabet", text: "abcdefghijklmn" },
  ]);
  const { hits } = await service.search({
    knowledgeBaseIds: [base.id],
    query: "alphabet",
  });
  assert.deepEqual(
    hits.map((hit) => [hit.text, hit.location.characters]),
    [
      ["abcdefghij", { start: 0, end: 10 }],
      ["efghijklmn", { start: 4, end: 14 }],
    ],
  );
});

test("duplicate passages don't fill the limit or hide another source", async (t) => {
  const { service } = await fixture(t, { chunkSize: 8, chunkOverlap: 0 });
  const base = await service.bases.create({ name: "docs" });
  await importText(service, base, [
    { title: "alpha", text: "archive!archive!archive!" },
    { title: "beta", text: "archive!archive!archive!" },
  ]);
  const { hits } = await service.search({
    knowledgeBaseIds: [base.id],
    query: "archive",
    limit: 2,
  });
  assert.equal(new Set(hits.map((hit) => hit.documentId)).size, 2);
  for (const hit of hits) {
    assert.equal(hit.text, "archive!");
    assert.deepEqual(hit.location.characters, { start: 0, end: 8 });
  }
});
