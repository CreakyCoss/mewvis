import assert from "node:assert/strict";
import test from "node:test";
import { selectionFor } from "../hooks/use-selection.ts";

test("selection works across filters, paging and sorting without mutating controlled keys", () => {
  const original = new Set([4, 1]);
  let keys = original;
  const scope = (visible) =>
    selectionFor(visible, keys, (next) => {
      keys = next;
    });

  assert.equal(scope([1, 2]).checked, "indeterminate");
  assert.equal(scope([4]).checked, true);
  assert.equal(scope([5]).checked, false);
  scope([1, 2]).selectVisible(true);
  assert.deepEqual([...original], [4, 1]);
  assert.deepEqual(scope([2, 1]).visible, [2, 1]);
  assert.equal(scope([1, 2]).count, 3);
  assert.equal(scope([1, 2]).hiddenCount, 1);
  scope([2, 1]).selectVisible(false);
  assert.deepEqual([...keys], [4]);
  scope([]).selectVisible(true);
  assert.equal(scope([]).checked, false);
  assert.equal(scope([]).hiddenCount, 1);
  scope([]).clear();
  assert.equal(keys.size, 0);
});

test("selecting and unselecting an individual key leaves other records intact", () => {
  let selected = new Set(["second"]);
  const state = () =>
    selectionFor(["first", "second"], selected, (keys) => {
      selected = keys;
    });
  state().select("first", true);
  assert.equal(state().checked, true);
  state().select("second", false);
  assert.equal(state().has("second"), false);
  assert.equal(state().has("first"), true);
  assert.equal(state().checked, "indeterminate");
});
