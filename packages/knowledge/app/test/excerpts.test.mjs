import test from "node:test";
import assert from "node:assert/strict";
import {
  createExcerptSelector,
  createSearchEvidence,
} from "../dist/excerpts.js";
import { evidenceRange } from "../dist/components/helpers.js";
import { sampleDocuments } from "../dist/components/sample-documents.js";

function excerpt(query, text) {
  const base = 813;
  const chars = Array.from(text);
  const result = createExcerptSelector(query)({
    text,
    location: {
      characters: { start: base, end: base + chars.length },
      lines: { start: 10, end: 10 + text.split("\n").length - 1 },
    },
  });
  const slice = ({ start, end }) =>
    chars.slice(start - base, end - base).join("");
  assert.equal(result.text, slice(result.characters));
  assert.ok(Array.from(result.text).length <= 400);
  const highlighted = slice(result.focus ?? result.characters);
  assert.ok(result.text.includes(highlighted));
  return { ...result, highlighted };
}

test("an exact error code keeps its answer and excludes adjacent codes", () => {
  const sections = sampleDocuments.find(
    (doc) => doc.title === "API 错误排查",
  ).sections;
  const body = sections.flat().join("\r\n");
  const result = excerpt("ｋｂ-４０３ 怎么处理？", body);
  assert.equal(result.text, sections[1].join("\r\n"));
  assert.deepEqual(result.lines, { start: 12, end: 13 });
});

test("score headings with the following paragraph to disambiguate similar topics", () => {
  const text = sampleDocuments
    .slice(0, 5)
    .map((doc) => doc.sections.flat().join("\n"))
    .join("\n\n");
  const result = excerpt("灰度发布要观察多久？", text);
  assert.match(result.highlighted, /观察 30 分钟/);
  assert.doesNotMatch(result.text, /回滚后/);
});

test("long unbroken paragraphs retain a late match even across window boundaries", () => {
  const text = "雨".repeat(2596) + "📕" + "SEA-217" + "风".repeat(600);
  const result = excerpt("sea-217", text);
  assert.match(result.highlighted, /SEA-217/);
  assert.ok(Array.from(result.highlighted).length <= 200);
});

test("search preview and reader locate the same answer within a later chunk", () => {
  const prefix = "前言📘\n".repeat(60);
  const before = "文档📂\r\n" + "其他说明。\r\n".repeat(80);
  const answer = "发票遗失请联系财务部。";
  const text = before + answer + "\r\n报销单归档。";
  const document = {
    id: "d",
    knowledgeBaseId: "b",
    revision: 7,
    text: prefix + text,
  };
  const hit = {
    id: "hit",
    knowledgeBaseId: "b",
    documentId: "d",
    documentRevision: 7,
    text,
    location: {
      characters: {
        start: Array.from(prefix).length,
        end: Array.from(prefix + text).length,
      },
      lines: { start: 61, end: 143 },
      page: 3,
      section: ["报销"],
    },
  };
  const locate = createSearchEvidence("发票遗失");
  const target = locate(hit);
  assert.equal(target.text, answer);
  assert.equal(hit.text, text);
  assert.deepEqual(target.location.lines, { start: 142, end: 142 });
  assert.equal(target.location.page, 3);
  assert.deepEqual(target.location.section, ["报销"]);
  const start = Array.from(prefix + before).length;
  assert.deepEqual(evidenceRange(document, target), {
    start,
    end: start + answer.length,
  });
  assert.equal(evidenceRange({ ...document, revision: 8 }, target), undefined);
  const unlocated = { ...hit, location: { page: 3 } };
  assert.equal(locate(unlocated), unlocated);
});

test("semantic hits without shared words preserve provider order and invalid spans cannot be located", () => {
  const text = "第一项。\n" + "示例文本。".repeat(150);
  const result = excerpt("unrelated", text);
  assert.ok(result.text.startsWith("第一项。"));
  assert.equal(result.focus, undefined);
  const provider = createExcerptSelector("示例")({
    text,
    location: { characters: { start: 12, end: 28 } },
  });
  assert.equal(provider.characters, undefined);
  assert.equal(provider.focus, undefined);
});
