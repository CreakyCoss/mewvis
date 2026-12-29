import assert from "node:assert/strict";
import test from "node:test";
import { acceptsFile, formatFileSize, previewKind } from "../lib/files.ts";
import { treePath, visibleTree } from "../lib/tree.ts";
import { virtualWindow } from "../lib/virtual-window.ts";

test("tree selection resolves a path even when its parent is collapsed", () => {
  const branches = [
    {
      id: "root",
      label: "Root",
      children: [
        { id: "drafts", label: "Drafts", children: [{ id: "a", label: "Notes" }] },
        { id: "shared", label: "Shared", disabled: true },
      ],
    },
    { id: "other", label: "Other" },
  ];
  assert.deepEqual(
    treePath(branches, "a").map((node) => node.id),
    ["root", "drafts", "a"],
  );
  assert.deepEqual(treePath(branches, undefined), []);
  assert.deepEqual(treePath(branches, "missing"), []);
  const flatten = (...keys) => visibleTree(branches, new Set(keys));
  assert.deepEqual(
    flatten("drafts").map((row) => row.node.id),
    ["root", "other"],
  );
  const rows = flatten("root", "drafts");
  assert.deepEqual(
    rows.map(({ node, level, parent, position, size }) => [node.id, level, parent, position, size]),
    [
      ["root", 1, undefined, 1, 2],
      ["drafts", 2, "root", 1, 2],
      ["a", 3, "drafts", 1, 1],
      ["shared", 2, "root", 2, 2],
      ["other", 1, undefined, 2, 2],
    ],
  );
});

test("fixed-height windows include partially visible rows and clamp after filtering", () => {
  assert.deepEqual(virtualWindow(0, 40, 200, 800, 4), { start: 0, end: 0, height: 0 });
  assert.deepEqual(virtualWindow(10000, 40, 200, 0, 3), { start: 0, end: 8, height: 400000 });
  assert.deepEqual(virtualWindow(10000, 40, 200, 201, 1), { start: 4, end: 12, height: 400000 });
  assert.deepEqual(virtualWindow(9, 40, 200, 390000, 0), { start: 4, end: 9, height: 360 });
  assert.deepEqual(virtualWindow(3, 40, 200, -20, -2), { start: 0, end: 3, height: 120 });
  for (const height of [0, -1, Infinity, NaN]) assert.throws(() => virtualWindow(5, height, 100, 0, 1), RangeError);
});

test("file filters accept extensions and MIME patterns, and previews exclude active document formats", () => {
  const image = { name: "sample.PNG", type: "image/png" };
  const readme = { name: "Notes.MD", type: "" };
  assert.equal(acceptsFile(readme, " .md, image/* "), true);
  assert.equal(acceptsFile(image, "image/*"), true);
  assert.equal(acceptsFile(image, "image/jpeg,IMAGE/PNG"), true);
  assert.equal(acceptsFile(image, ""), true);
  assert.equal(acceptsFile({ name: "a.md.exe", type: "application/octet-stream" }, ".md"), false);
  assert.equal(previewKind(image), "image");
  assert.equal(previewKind(readme), "text");
  assert.equal(previewKind({ name: "drawing.svg", type: "image/svg+xml" }), "metadata");
  assert.equal(previewKind({ name: "doc.pdf", type: "application/pdf" }), "metadata");
  assert.equal(previewKind({ name: "page.html", type: "text/html" }), "text");
  assert.equal(formatFileSize(0), "0 B");
  assert.equal(formatFileSize(1536), "1.5 KB");
  assert.equal(formatFileSize(5 * 1024 * 1024), "5 MB");
});
