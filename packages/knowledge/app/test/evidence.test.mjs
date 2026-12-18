import test from "node:test";
import assert from "node:assert/strict";
import { evidenceRange, digestText } from "../dist/components/helpers.js";

test("evidence offsets apply only to matching document, revision, Unicode range and source text", () => {
  const document = {
    id: "d",
    knowledgeBaseId: "b",
    revision: "r2",
    text: "猫🐈申请权限。",
  };
  const hit = {
    id: "h",
    knowledgeBaseId: "b",
    documentId: "d",
    documentRevision: "r2",
    text: "🐈申请",
    location: { characters: { start: 1, end: 4 } },
  };
  assert.deepEqual(evidenceRange(document, hit), { start: 1, end: 4 });
  for (const change of [
    { documentRevision: "r1" },
    { knowledgeBaseId: "other" },
    { documentId: "other" },
    { text: "different" },
    { location: { characters: { start: -1, end: 4 } } },
  ])
    assert.equal(evidenceRange(document, { ...hit, ...change }), undefined);
});

test("pasted text has a stable external identity", async () => {
  assert.equal(await digestText("资料正文"), await digestText("资料正文"));
  assert.notEqual(await digestText("资料正文"), await digestText("另一份正文"));
});
