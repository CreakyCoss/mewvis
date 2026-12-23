import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { setup } from "../../../../packages/knowledge/service/test/workspace.mjs";
import { searchFetch, searchProvider } from "../../../../packages/knowledge/service/test/http-search.mjs";
import { waitJob } from "../../../../packages/knowledge/service/test/helpers.mjs";

// Use real SDK/HTTP connections. Only the window's current session is supplied by the test.
const { outputFiles } = await build({
  stdin: {
    contents:
      'export * from "./retrieval";export {select} from "./connection"; export {buildAgentPrompt} from "../chat/desktop/context"',
    resolveDir: fileURLToPath(new URL("../../src/knowledge/", import.meta.url)),
  },
  format: "esm",
  bundle: true,
  write: false,
  platform: "node",
  plugins: [
    {
      name: "session",
      setup(builder) {
        builder.onResolve({ filter: /^\.\/connection$/ }, () => ({ path: "session", namespace: "test" }));
        builder.onLoad({ filter: /.*/, namespace: "test" }, () => ({
          contents: `
      let state;
      export function select(client, settings={mode:"managed"}) {state={client, service:{settings}}}
      export const knowledgeConnection={getSnapshot:()=>state};
      export async function getKnowledgeClient(signal){signal.throwIfAborted();return state.client}
    `,
        }));
      },
    },
  ],
});
const { knowledgeDirectory, listKnowledgeDocuments, retrieveKnowledge, loadCitation, select, buildAgentPrompt } =
  await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"));

test("chat scopes identical base ids to selected connections, observes limits, cancellation and partial failures", async (t) => {
  const { knowledge: k } = await setup(t, { serviceOptions: { fetch: searchFetch } });
  select(k);
  const a = await k.connections.create({ name: "甲", ...searchProvider });
  await k.connections.create({ name: "乙", ...searchProvider });
  const page = knowledgeDirectory();
  const dir = await page;
  const keys = dir.targets.map((t) => t.option.value);
  assert.equal(new Set(keys).size, 2);
  assert.ok(dir.targets.every((t) => t.baseId === "guide" && t.option.isDefault === false && t.limit <= 5));
  const query = (ids, signal = new AbortController().signal) => retrieveKnowledge(page, ids, "报销", signal);
  assert.equal(await query([]), undefined);
  const both = await query(keys);
  assert.equal(both.notice, undefined);
  assert.deepEqual(
    both.citations.slice(0, 2).map((c) => c.target),
    keys,
  );
  assert.ok(both.citations.every((c) => !c.document));
  const one = await query([keys[0], keys[0]]);
  assert.ok(one.citations.length && one.citations.every((c) => c.target === keys[0]));
  await assert.rejects(query(keys, AbortSignal.abort()), { name: "AbortError" });
  const missing = await query(["guide"]);
  assert.equal(missing.citations.length, 0);
  assert.ok(missing.notice);
  select(k, { mode: "external", endpoint: "https://example.invalid" });
  assert.equal((await query(keys)).citations.length, 0);
  select(k);
  await k.connections.remove(a.id);
  const partial = await query(keys);
  assert.match(partial.notice, /部分/);
  assert.ok(partial.citations.length && partial.citations.every((c) => c.library.startsWith("乙 / ")));
});

test("chat gives retrieval 30 seconds and a user stop interrupts the wait", async (t) => {
  const pending = new Promise(() => {});
  const deadline = new AbortController();
  const timeout = t.mock.method(AbortSignal, "timeout", () => deadline.signal);
  const ask = (signal) => retrieveKnowledge(pending, ["guide"], "报销", signal);
  const stop = new AbortController();
  const interrupted = ask(stop.signal);
  assert.deepEqual(timeout.mock.calls[0].arguments, [30_000]);
  stop.abort();
  await assert.rejects(interrupted, { name: "AbortError" });

  const timedOut = ask(new AbortController().signal);
  deadline.abort();
  const result = await timedOut;
  assert.deepEqual(result.citations, []);
  assert.ok(result.notice);
});

test("chat retrieves only selected bases, keeps readable excerpts and revalidates source identity", async (t) => {
  const { root, knowledge: k } = await setup(t);
  select(k);
  const directory = join(root, "data");
  await mkdir(directory);
  const { id } = await k.connections.create({ name: "本地", provider: "builtin", config: { directory } });
  const kb = await k.open(id);
  try {
    for (const name of ["甲", "乙"]) {
      const { id: knowledgeBaseId } = await kb.bases.create({ name });
      const job = await waitJob(
        kb,
        await kb.documents.import({
          knowledgeBaseId,
          documents: [{ title: name + ".md", text: "# " + name + "手册\n\n海鸥计划归档联系人为小明。" }],
        }),
      );
      assert.equal(job.state, "succeeded");
    }
  } finally {
    await kb.close();
  }
  const page = knowledgeDirectory();
  const dir = await page;
  const key = dir.targets.find((t) => t.option.label === "甲").option.value;
  const signal = new AbortController().signal;
  const result = await retrieveKnowledge(page, [key], "海鸥计划归档联系人", signal);
  assert.ok(result.citations.length);
  assert.ok(result.citations.every((c) => c.library === "本地 / 甲"));
  const ref = result.citations[0];
  assert.ok(ref.document);
  const { document, evidence } = await loadCitation(ref, signal, page);
  assert.equal(document.revision, evidence.documentRevision);
  assert.match(evidence.text, /小明/);
  select(k, { mode: "external", endpoint: "https://example.invalid" });
  await assert.rejects(loadCitation(ref, signal, page));
});

test("chat sends bounded context and locates a single original paragraph across overlapping chunks", async (t) => {
  const { root, knowledge: k } = await setup(t);
  select(k);
  const directory = join(root, "passages");
  await mkdir(directory);
  const { id } = await k.connections.create({
    name: "本地",
    provider: "builtin",
    config: { directory, chunkSize: 360, chunkOverlap: 150 },
  });
  const kb = await k.open(id);
  const query = "蓝色信封交给了谁";
  const answer = "林岑把蓝色信封交给了许知遥。";
  const before = ("🌙".repeat(28) + "。\n").repeat(9);
  const text = before + answer + "\n" + ("晚".repeat(28) + "。\n").repeat(16);
  try {
    const { id: knowledgeBaseId } = await kb.bases.create({ name: "手稿" });
    await waitJob(kb, await kb.documents.import({ knowledgeBaseId, documents: [{ title: "第一章.md", text }] }));
    const raw = await kb.search({ knowledgeBaseIds: [knowledgeBaseId], query });
    assert.equal(raw.hits.length, 2);
    const page = knowledgeDirectory();
    const signal = new AbortController().signal;
    const target = (await page).targets[0].option.value;
    const result = await retrieveKnowledge(page, [target], query, signal);
    assert.equal(result.citations.length, 1);
    const ref = result.citations[0];
    const quote = Array.from(ref.text);
    assert.ok(quote.length > answer.length && quote.length <= 400);
    assert.equal(ref.text, Array.from(text).slice(ref.document.start, ref.document.end).join(""));
    const prompt = buildAgentPrompt("", { blocks: [], skills: [], tools: [], agent: null }, result);
    assert.ok(prompt.requestContext.includes(ref.text));
    assert.ok(!prompt.requestContext.includes(before));
    const { document, evidence } = await loadCitation(ref, signal, page);
    assert.equal(document.text, text);
    assert.equal(evidence.text, answer);
    assert.deepEqual(evidence.location.characters, { start: 270, end: 270 + answer.length });
    assert.equal(ref.location, "第 10–10 行");
    const historic = structuredClone(ref);
    delete historic.document.focus;
    assert.equal((await loadCitation(historic, signal, page)).evidence.text, ref.text);
    ref.document.focus.start = ref.document.start - 1;
    await assert.rejects(loadCitation(ref, signal, page), /引用位置无效/);
  } finally {
    await kb.close();
  }
});

test("document selection lists real titles and limits ranking to the chosen documents in each base", async (t) => {
  const { root, knowledge: k } = await setup(t);
  select(k);
  const directory = join(root, "docs");
  await mkdir(directory);
  const { id } = await k.connections.create({ name: "资料", provider: "builtin", config: { directory } });
  const kb = await k.open(id);
  try {
    for (const name of ["手册", "须知"]) {
      const { id: knowledgeBaseId } = await kb.bases.create({ name });
      const job = await waitJob(
        kb,
        await kb.documents.import({
          knowledgeBaseId,
          documents: Array.from({ length: 12 }, (_, index) => ({
            title: name + index + ".md",
            text: "海鸥计划归档负责人 " + index,
          })),
        }),
      );
      assert.equal(job.state, "succeeded");
    }
    const page = knowledgeDirectory();
    const { targets } = await page;
    const keys = targets.map((t) => t.option.value);
    assert.ok(targets.every((t) => t.option.documentSelection));
    const docs = await listKnowledgeDocuments(keys[0], page);
    assert.equal(docs.length, 12);
    assert.ok(docs.every((doc) => doc.state === "ready" && doc.title.endsWith(".md") && !("text" in doc)));
    const search = (ids, scope) => retrieveKnowledge(page, ids, "海鸥计划归档", new AbortController().signal, scope);
    const unfiltered = await search([keys[0]], {});
    assert.ok(unfiltered.citations.length);
    const chosen = docs.find((doc) => !unfiltered.citations.some((c) => c.document.id === doc.id));
    const scope = { [keys[0]]: [chosen.id] };
    const filtered = await search([keys[0]], scope);
    assert.deepEqual(
      filtered.citations.map((c) => c.document.id),
      [chosen.id],
    );
    const mixed = await search(keys, scope);
    assert.ok(mixed.citations.some((c) => c.target === keys[1]));
    assert.deepEqual(
      mixed.citations.filter((c) => c.target === keys[0]).map((c) => c.document.id),
      [chosen.id],
    );
    for (const ids of [[], ["gone"]]) assert.deepEqual((await search([keys[0]], { [keys[0]]: ids })).citations, []);
    await assert.rejects(
      kb.search({ query: "归档", knowledgeBaseIds: targets.map((t) => t.baseId), documentIds: [chosen.id] }),
    );
  } finally {
    await kb.close();
  }
});

test("independent page loads read the SDK directly, including immediately after an empty or failed read", async (t) => {
  const { knowledge: k, root } = await setup(t);
  select(k);
  const list = k.catalog.list;
  let reads = 0;
  k.catalog.list = (options) => {
    reads++;
    if (reads === 3) throw new Error("offline");
    return list(options);
  };
  const [chat, editor] = await Promise.all([knowledgeDirectory(), knowledgeDirectory()]);
  assert.deepEqual(chat.targets, []);
  assert.deepEqual(editor.targets, []);
  assert.equal(reads, 2);
  assert.match((await knowledgeDirectory()).notice, /暂不可用/);
  assert.deepEqual(await knowledgeDirectory(), { targets: [], notice: undefined });
  assert.equal(reads, 4);

  const directory = join(root, "notes");
  await mkdir(directory);
  const local = await k.connections.create({ name: "资料", provider: "builtin", config: { directory } });
  const client = await k.open(local.id);
  await client.bases.create({ name: "手册" });
  await client.bases.create({ name: "规范" });
  await client.close();
  await k.connections.create({ name: "资料", ...searchProvider });
  const result = await knowledgeDirectory();
  assert.equal(result.targets.length, 3);
  const [one, two, three] = result.targets.map((t) => t.option);
  assert.equal(one.connectionKey, two.connectionKey);
  assert.notEqual(one.connectionKey, three.connectionKey);
  assert.equal(three.providerId, "http-search");
  assert.equal(three.providerName, "HTTP 检索");
  assert.equal(reads, 5);
  await k.connections.remove(local.id);
  assert.equal((await knowledgeDirectory()).targets.length, 1);
  assert.equal(reads, 6);
});
