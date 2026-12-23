import test from "node:test";
import assert from "node:assert/strict";
import { fixture, importText } from "../../service/test/helpers.mjs";
import { sampleDocuments } from "../dist/components/sample-documents.js";
import {
  createSampleSearch,
  sampleQueries,
} from "../dist/components/sample-search.js";

test("the preview distinguishes related subjects, exact identifiers and absent topics", () => {
  const search = createSampleSearch();
  assert.equal(search("   ").hits.length, sampleDocuments.length);
  assert.deepEqual(
    sampleQueries.map((q) => search(q).hits[0]?.title),
    ["发布流程", "差旅报销指南", "年假与考勤", "API 错误排查", undefined],
  );
  assert.deepEqual(search("ｋｂ-４０３").terms, ["kb-403"]);
  assert.deepEqual(search("KB-404").hits, []);
  assert.deepEqual(search("电脑怎么开机").hits, []);
  assert.deepEqual(search("？？？").hits, []);
  assert.equal(search("归档联系人").hits[0].title, "海鸥计划交付清单");
  assert.equal(search("住宿标准").hits[0].title, "出差预订标准");
  assert.ok(search("交付").hits.some((doc) => doc.title === "设计规范"));
});

test("the offline examples return the same documents in order as built-in SQLite keyword search", async (t) => {
  const { service } = await fixture(t);
  const base = await service.bases.create({ name: "preview check" });
  await importText(
    service,
    base,
    sampleDocuments.map(({ title, sections }) => ({
      title,
      text: sections.flat().join("\n"),
    })),
  );
  const search = createSampleSearch();
  for (const query of [
    ...sampleQueries,
    "交付",
    "灰度",
    "申请年假",
    "陈屿",
    "海鸥计划 归档联系人",
    "Ｐ０",
    "SEA-217",
    "kb-404",
    "会议室可以提前几天预订",
    "电脑怎么开机",
  ]) {
    const { hits } = await service.search({
      knowledgeBaseIds: [base.id],
      query,
      mode: "keyword",
      limit: sampleDocuments.length,
    });
    assert.deepEqual(
      search(query).hits.map((doc) => doc.title),
      hits.map((hit) => hit.title),
      query,
    );
  }
});
