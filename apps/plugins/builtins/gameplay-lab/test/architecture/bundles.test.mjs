import test from "node:test";
import assert from "node:assert/strict";
import { relative, resolve } from "node:path";
import { bundle, root } from "../helpers.mjs";

// Inspect both the reachable dependency graph and what survives tree shaking.
// Externalizing packages would hide accidental SDK or React dependencies.
function buildEntry(entry) {
  const { metafile } = bundle(
    "import * as entry from " +
      JSON.stringify("./" + entry) +
      ";export default entry",
    {
      platform: "browser",
      packages: "bundle",
      format: "esm",
      treeShaking: true,
      outdir: "virtual",
      loader: { ".css": "css", ".webp": "dataurl" },
      define: { "process.env.NODE_ENV": '"production"' },
    },
  );
  const local = (p) => relative(root, resolve(p)).replaceAll("\\", "/");
  const inputs = Object.keys(metafile.inputs)
    .filter((p) => p !== "<stdin>")
    .map(local);
  const emitted = new Set();
  for (const output of Object.values(metafile.outputs)) {
    assert.deepEqual(output.imports, []);
    for (const [file, info] of Object.entries(output.inputs))
      if (info.bytesInOutput > 0) emitted.add(local(file));
  }
  return { inputs, emitted: [...emitted] };
}
for (const [entry, allowed, mustInclude] of [
  ["editor", /^editor\//, ["editor/kernel/runtime/", "editor/kernel/editing/"]],
  [
    "app/projects/repository",
    /^(app\/(host|projects)|editor\/protocol)\//,
    ["app/projects/repository", "app/projects/disk"],
  ],
  [
    "templates",
    /^(templates\/|editor\/protocol\/|(?:\.\.\/)+assets\/.*\.webp\?inline$)/,
    [
      "templates/catalog",
      "templates/board/",
      "templates/story/",
      "templates/tower-defense/",
    ],
  ],
  [
    "renderer/rule-library",
    /^(renderer\/rule-library|editor\/protocol)\//,
    ["renderer/rule-library/"],
  ],
  [
    "renderer/player",
    /^(renderer\/(player\.ts|views\/(player|shared|grid|graph)\/|registry\/|theme\/player)|editor\/protocol\/|.*node_modules\/)/,
    [
      "renderer/views/player/",
      "renderer/views/grid/Map",
      "renderer/views/graph/Passage",
    ],
  ],
  [
    "app/App",
    /^(app|editor|templates|renderer)\/|^.*node_modules\/|^(?:\.\.\/)+(assets|packages\/(plugin\/sdk|product-config))\//,
    [
      "app/bootstrap/",
      "app/projects/repository",
      "editor/kernel/",
      "templates/board/",
      "renderer/views/simple/",
      "renderer/views/advanced/",
      "renderer/views/player/",
    ],
  ],
]) {
  test(entry + " bundles on its own with only its allowed dependencies", () => {
    const { inputs, emitted } = buildEntry(entry);
    for (const files of [inputs, emitted]) {
      assert.deepEqual(
        files.filter((p) => !allowed.test(p) && !p.endsWith("<stdin>")),
        [],
      );
      if (entry === "app/projects/repository")
        assert.deepEqual(
          files.filter((p) => /\.tsx|node_modules|\/creation\./.test(p)),
          [],
        );
      if (entry === "renderer/player")
        assert.deepEqual(
          files.filter((p) =>
            /rule-library|FlowCanvas|RoutePanel|\/app-sdk\//.test(p),
          ),
          [],
        );
    }
    for (const part of mustInclude)
      assert.ok(
        emitted.some((p) => p.startsWith(part)),
        "missing live implementation " + part,
      );
  });
}
