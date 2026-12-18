import test from "node:test";
import assert from "node:assert/strict";
import {
  acceptsFiles,
  availableBase,
  importModes,
} from "../dist/components/capabilities.js";

test("workspace intersects service and base access and uses the tighter advertised limits", () => {
  const service = {
    methods: [
      "search",
      "documents.importFiles",
      "attachments.createUpload",
      "attachments.completeUpload",
    ],
    idempotency: true,
    searchModes: ["vector", "keyword"],
    filterOperators: ["eq"],
    limits: { maxSearchResults: 5, maxAttachmentBytes: 1024 },
    fileExtensions: [".pdf", ".txt"],
  };
  const caps = {
    ...service,
    methods: [...service.methods, "documents.preview"],
    searchModes: ["keyword"],
    limits: { maxPageSize: 9, maxSearchResults: 20 },
    fileExtensions: [".PDF", ".md"],
    idempotency: false,
  };
  const result = availableBase({ capabilities: caps }, service).capabilities;
  assert.deepEqual(result.methods, service.methods);
  assert.deepEqual(result.searchModes, ["keyword"]);
  assert.deepEqual(result.fileExtensions, [".pdf"]);
  assert.deepEqual(result.limits, {
    maxPageSize: 9,
    maxAttachmentBytes: 1024,
    maxSearchResults: 5,
  });
  assert.equal(result.idempotency, false);
  assert.equal(acceptsFiles(result), true);
  assert.equal(
    acceptsFiles({ ...result, methods: ["documents.importFiles"] }),
    false,
  );
  assert.equal(acceptsFiles({ ...result, fileExtensions: [] }), false);
});

test("file replacement uses document ID even when a provider has no external IDs", () => {
  const caps = {
    methods: [
      "documents.import",
      "documents.importFiles",
      "attachments.createUpload",
      "attachments.completeUpload",
    ],
  };
  const document = { id: "document" };
  assert.deepEqual(importModes(caps, document), {
    allowFiles: true,
    allowText: false,
    available: true,
  });
  assert.equal(
    importModes({ methods: ["documents.import"] }, document).available,
    false,
  );
  assert.equal(
    importModes(caps, { ...document, externalId: "manual" }).allowText,
    true,
  );
  assert.equal(importModes(caps).allowText, true);
});
