import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import ts from "typescript";
import { filterSamples, groups, samples } from "../main/library/catalog.ts";

test("every shared component module has exactly one catalog entry", async () => {
  const ui = new URL(".", import.meta.resolve("design-system/components/ui/button"));
  const files = [...(await readdir(ui)).map((file) => "ui/" + file), ...(await readdir(new URL("../", ui)))].filter(
    (file) => file.endsWith(".tsx"),
  );
  assert.deepEqual(samples.map(({ path }) => path + ".tsx").sort(), files.sort());
  assert.equal(new Set(samples.map((sample) => sample.id)).size, samples.length);
  assert.equal(new Set(groups.map((group) => group.title)).size, groups.length);
});

test("search matches names, paths and usage within a category", () => {
  const find = (category, term) => filterSamples(category, term).flatMap((group) => group.items.map((item) => item.id));
  assert.deepEqual(find("", "  输入框 组合 "), ["input-group"]);
  assert.deepEqual(find("", "design-system/components/ui/input-group"), ["input-group"]);
  assert.deepEqual(find("", "AlertDialog"), ["alert-dialog"]);
  assert.deepEqual(find("", "ALERT-dialog"), ["alert-dialog"]);
  assert.deepEqual(find("浮层", "二次确认"), ["alert-dialog"]);
  assert.deepEqual(find("反馈", "AlertDialog"), []);
  assert.equal(find("", " ").length, samples.length);
});

test("copied TSX examples typecheck as independent modules against the installed packages", () => {
  const options = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.ReactJSX,
    exactOptionalPropertyTypes: true,
    strict: true,
    skipLibCheck: true,
    noEmit: true,
  };
  const sources = new Map(
    samples.map(({ id, code }) => [fileURLToPath(new URL("./" + id + ".tsx", import.meta.url)), code]),
  );
  const host = ts.createCompilerHost(options);
  const readFile = host.readFile;
  host.readFile = (file) => sources.get(file) ?? readFile(file);
  const program = ts.createProgram([...sources.keys()], options, host);
  const errors = ts.getPreEmitDiagnostics(program);
  assert.equal(ts.formatDiagnostics(errors, host), "");
});
