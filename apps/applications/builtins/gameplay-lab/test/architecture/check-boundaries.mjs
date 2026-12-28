// A design-time source boundary check. It does not replace runtime or bundle tests.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
const ts = createRequire(
  createRequire(import.meta.url).resolve("@mewvis/app-dev/tooling"),
)("typescript");
const roots = ["editor", "templates", "renderer", "app"];
const sources = /\.[cm]?[jt]sx?$/;
const normalize = (s) => s.split(path.sep).join("/");
const moduleId = (s) => s.replace(sources, "").replace(/\/index$/, "");
const inside = (s, area) => s === area || s.startsWith(area + "/");
const react = /^(?:react|react-dom|lucide-react)(?:\/|$)/;
const sdk = /^@mewvis\/app-sdk(?:\/|$)/;
const editorPorts = ["editor", "editor/protocol"];
const player = ["renderer/player", "renderer/contracts"];
function denied(file, destination) {
  const from = moduleId(file),
    to = moduleId(destination);
  const [a, b] = from.split("/");
  const [x, y] = to.split("/");
  if (inside(to, "..") || path.isAbsolute(to)) return "outside source root";
  if (!roots.includes(a)) return "unexpected source area";
  if (x === "@external") {
    const spec = to.slice("@external/".length);
    if (sdk.test(spec) && !inside(from, "app/host"))
      return "SDK belongs to app/host";
    if (
      react.test(spec) &&
      (a === "editor" ||
        a === "templates" ||
        inside(from, "renderer/rule-library") ||
        inside(from, "renderer/contracts") ||
        isService(from))
    )
      return "headless code imports a UI package";
    if (
      (a === "editor" || a === "templates") &&
      /^(node:|@mewvis\/)/.test(spec)
    )
      return "platform dependency";
    return;
  }
  if (!roots.includes(x)) return "unknown local module";
  if (a === "editor") {
    if (x !== "editor") return "editor depends on upper layer";
    if (b === "protocol" && y !== "protocol")
      return "protocol depends on implementation";
    if (b === "extension" && !["protocol", "extension"].includes(y))
      return "extension depends on implementation";
    if (b === "kernel" && !["kernel", "protocol", "extension"].includes(y))
      return "kernel depends on concrete module or facade";
    if (
      b === "modules" &&
      !["protocol", "extension"].includes(y) &&
      !inside(to, from.split("/").slice(0, 3).join("/"))
    )
      return "module uses private implementation";
    if (!b && y === "modules") return "facade loads default modules";
    return;
  }
  if (a === "templates") {
    if (x !== "templates" && !editorPorts.includes(to))
      return "templates use private or non-editor API";
    if (!b && inside(to, "templates/presets")) return "catalog exposes presets";
    return;
  }
  if (a === "renderer") {
    if (x !== "renderer" && to !== "editor/protocol")
      return "renderer crosses a public boundary";
    if (b === "contracts" && x === "renderer" && y !== "contracts")
      return "contracts load implementation";
    if (
      b === "rule-library" &&
      x === "renderer" &&
      !["rule-library", "contracts"].includes(y)
    )
      return "rule library depends on views";
    return;
  }
  if (b === "host" && !inside(to, "app/host"))
    return "host imports business logic";
  if (b === "bootstrap") {
    if (
      x === "app" ||
      editorPorts.includes(to) ||
      /^editor\/modules\/[^/]+$/.test(to) ||
      ["templates", "templates/contracts", "renderer", ...player].includes(to)
    )
      return;
    return "bootstrap uses private API";
  }
  if (x === "app") {
    if (y === "bootstrap" && from !== "app/App")
      return "service imports bootstrap";
    if (
      b === "play" &&
      ["workbench", "projects"].includes(y) &&
      to !== "app/projects/project"
    )
      return "play depends on creation or workbench";
    if (b === "projects" && ["play", "workbench"].includes(y))
      return "projects depend on active session";
    if (from === "app/workbench/edit-session" && y === "play")
      return "edit session depends on play";
    if (isService(from) && /\.(?:jsx|tsx)$/.test(destination))
      return "service loads a view";
    if (
      /^app\/projects\/(repository|codec|assets|project)$/.test(from) &&
      to === "app/projects/creation"
    )
      return "storage calls creation";
    return;
  }
  if (editorPorts.includes(to)) return;
  if (
    x === "templates" &&
    b === "projects" &&
    !isStorage(from) &&
    to === "templates/contracts"
  )
    return;
  if (x === "renderer" && !isService(from)) {
    if (b === "play" && player.includes(to)) return;
    if (b === "workbench" && ["renderer", ...player].includes(to)) return;
  }
  return "app uses non-public entry or wrong dependency";
}
function isStorage(from) {
  return /^app\/projects\/(repository|codec|assets|project)$/.test(from);
}
function isService(from) {
  return (
    isStorage(from) ||
    /^app\/(projects\/creation|workbench\/(edit-session|recovery)|play\/(run-session|replay))$/.test(
      from,
    )
  );
}

// Resolve specifiers via TypeScript for path aliases, re-exports, and .js imports of .ts.
// The scope is JS/TS source. Asset paths and emitted chunks need separate tests.
function imports(file, source) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const list = [];
  function visit(n) {
    let spec;
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n))
      spec = n.moduleSpecifier;
    else if (ts.isImportTypeNode(n)) spec = n.argument.literal;
    else if (
      ts.isImportEqualsDeclaration(n) &&
      ts.isExternalModuleReference(n.moduleReference)
    )
      spec = n.moduleReference.expression;
    else if (
      ts.isCallExpression(n) &&
      (n.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(n.expression) && n.expression.text === "require"))
    )
      spec = n.arguments[0];
    if (spec) {
      list.push({
        line: tree.getLineAndCharacterOfPosition(n.getStart()).line + 1,
        spec: ts.isStringLiteralLike(spec) ? spec.text : null,
      });
    }
    ts.forEachChild(n, visit);
  }
  visit(tree);
  return list;
}
function transitive(graph) {
  const problems = [];
  for (const [start, targets] of graph) {
    let forbidden;
    if (
      ["renderer/player", "app/play/PlayPage", "app/play/run-session"].includes(
        start,
      )
    ) {
      forbidden = (s) =>
        inside(s, "templates") ||
        inside(s, "app/workbench") ||
        [
          "renderer",
          "app/projects/creation",
          "app/bootstrap",
          "app/App",
        ].includes(s) ||
        /^renderer\/(rule-library|tools|views\/(simple|advanced))(\/|$)/.test(
          s,
        );
    } else if (
      [
        "app/projects/repository",
        "app/projects/codec",
        "app/projects/assets",
      ].includes(start)
    ) {
      forbidden = (s) =>
        inside(s, "templates") ||
        inside(s, "renderer") ||
        ["app/projects/creation", "app/bootstrap", "app/App"].includes(s) ||
        react.test(s.replace(/^@external\//, ""));
    } else if (start === "editor" || start === "editor/kernel") {
      forbidden = (s) => inside(s, "editor/modules");
    } else continue;
    const seen = new Set([start]);
    const todo = targets.map((t) => [start, t]);
    for (const route of todo) {
      const here = route.at(-1);
      if (seen.has(here)) continue;
      seen.add(here);
      if (forbidden(here)) {
        problems.push("forbidden dependency path: " + route.join(" -> "));
        continue;
      }
      for (const t of graph.get(here) ?? []) todo.push([...route, t]);
    }
  }
  return problems;
}
function scan(root, final) {
  if (!existsSync(root) || !statSync(root).isDirectory())
    throw Error("Missing source directory: " + root);
  const config = ts.findConfigFile(root, ts.sys.fileExists);
  const options = config
    ? ts.getParsedCommandLineOfConfigFile(
        config,
        {},
        {
          ...ts.sys,
          onUnRecoverableConfigFileDiagnostic(d) {
            throw Error(String(d.messageText));
          },
        },
      )?.options
    : { moduleResolution: ts.ModuleResolutionKind.Bundler };
  const problems = [];
  const graph = new Map();
  let files = 0,
    count = 0;
  for (const rel of readdirSync(root, { recursive: true })
    .map(normalize)
    .sort()) {
    const full = path.resolve(root, rel);
    if (
      !rel.includes("/") &&
      statSync(full).isDirectory() &&
      !roots.includes(rel)
    )
      problems.push("unexpected directory: " + rel);
    if (!sources.test(rel) || !statSync(full).isFile()) continue;
    files++;
    if (!roots.includes(rel.split("/")[0]))
      problems.push("unexpected file: " + rel);
    if (/^editor\/.*\.[jt]sx$/.test(rel))
      problems.push("UI file under editor: " + rel);
    const deps = [];
    for (const { line, spec } of imports(rel, readFileSync(full, "utf8"))) {
      count++;
      const at = rel + ":" + line;
      if (spec === null) {
        problems.push(at + " nonliteral import");
        continue;
      }
      const local = spec.startsWith(".") || path.isAbsolute(spec);
      const result = ts.resolveModuleName(
        spec,
        full,
        options ?? {},
        ts.sys,
      ).resolvedModule;
      let dest;
      if (result && !result.isExternalLibraryImport)
        dest = normalize(path.relative(root, result.resolvedFileName));
      else if (local) {
        if (
          /\.(?:webp|png|svg|css|json)(?:\?inline)?$/i.test(spec) &&
          existsSync(path.resolve(path.dirname(full), spec.split("?")[0]))
        )
          continue;
        problems.push(at + " unresolved local source " + spec);
        continue;
      } else dest = "@external/" + spec;
      const error = denied(rel, dest);
      if (error) problems.push(at + " " + error + " -> " + dest);
      deps.push(moduleId(dest));
    }
    graph.set(moduleId(rel), deps);
  }
  if (!files) problems.push("no source files");
  if (final) {
    for (const entry of [
      "editor/index.ts",
      "editor/extension.ts",
      "editor/protocol/index.ts",
      "editor/modules/core/index.ts",
      "editor/modules/grid/index.ts",
      "editor/modules/graph/index.ts",
      "templates/index.ts",
      "renderer/index.ts",
      "renderer/contracts.ts",
      "renderer/player.ts",
      "app/App.tsx",
      "app/bootstrap",
      "app/projects/repository.ts",
      "app/workbench/edit-session.ts",
      "app/play/run-session.ts",
      "app/host",
    ]) {
      if (!existsSync(path.resolve(root, entry)))
        problems.push("missing: " + entry);
    }
  }
  problems.push(...transitive(graph));
  console.log(
    JSON.stringify({ files, imports: count, violations: problems.length }),
  );
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exitCode = 1;
  }
}

function selfTest() {
  const pass = [
    ["editor/kernel/runtime/index.ts", "editor/protocol/index.ts"],
    ["editor/modules/core/index.ts", "editor/extension.ts"],
    ["editor/modules/graph/index.ts", "editor/modules/graph/events.ts"],
    ["templates/board/index.ts", "editor/protocol/index.ts"],
    ["templates/board/index.ts", "templates/presets/walk.ts"],
    ["renderer/views/grid/map.tsx", "renderer/contracts.ts"],
    ["renderer/rule-library/index.ts", "editor/protocol/index.ts"],
    ["app/projects/creation.ts", "templates/contracts.ts"],
    ["app/projects/repository.ts", "editor/index.ts"],
    ["app/play/PlayPage.tsx", "renderer/player.ts"],
    ["app/workbench/edit-host.ts", "renderer/contracts.ts"],
    ["app/bootstrap/index.ts", "editor/modules/graph/index.ts"],
    ["app/host/files.ts", "@external/@mewvis/app-sdk/files"],
    ["app/App.tsx", "app/bootstrap/index.ts"],
  ];
  const fail = [
    ["editor/kernel/index.ts", "editor/modules/grid/index.ts"],
    ["editor/modules/core/index.ts", "editor/kernel/runtime/context.ts"],
    ["editor/protocol/index.ts", "editor/kernel/index.ts"],
    ["editor/modules/grid/target.ts", "editor/modules/graph/model.ts"],
    ["editor/index.ts", "templates/index.ts"],
    ["editor/index.ts", "@external/react"],
    ["templates/board/index.ts", "editor/kernel/editing/index.ts"],
    ["templates/index.ts", "templates/presets/trade.ts"],
    ["templates/story/index.ts", "renderer/rule-library/index.ts"],
    ["renderer/views/simple/index.tsx", "templates/contracts.ts"],
    ["renderer/rule-library/index.ts", "templates/presets/trade.ts"],
    ["renderer/rule-library/index.ts", "@external/react/jsx-runtime"],
    ["renderer/contracts.ts", "renderer/index.ts"],
    ["app/workbench/edit-session.ts", "@external/react"],
    ["app/projects/repository.ts", "templates/contracts.ts"],
    ["app/projects/repository.ts", "app/projects/creation.ts"],
    ["app/play/PlayPage.tsx", "renderer/index.ts"],
    ["app/play/run-session.ts", "app/workbench/edit-session.ts"],
    ["app/workbench/WorkbenchPage.tsx", "@external/@mewvis/app-sdk/files"],
    ["app/host/storage.ts", "app/projects/project.ts"],
    ["app/bootstrap/index.ts", "templates/presets/x.ts"],
    ["app/bootstrap/index.ts", "../editor/index.ts"],
    ["app/bootstrap/index.ts", "editor/modules/graph/private.ts"],
  ];
  for (const pair of pass)
    assert.equal(denied(...pair), undefined, pair.join(" -> "));
  for (const pair of fail) assert.ok(denied(...pair), pair.join(" -> "));
  const edges = imports(
    "a.ts",
    [
      'import type { X } from "a"',
      'export * from "b"',
      'type C = import("c").T',
      'const d = import("d")',
      'const e = require("e")',
      'import f = require("f")',
      "const g = import(name)",
    ].join("\n"),
  );
  assert.deepEqual(
    edges.map((x) => x.spec),
    ["a", "b", "c", "d", "e", "f", null],
  );
  assert.deepEqual(
    edges.map((x) => x.line),
    [1, 2, 3, 4, 5, 6, 7],
  );
  const graph = new Map([
    ["renderer/player", ["renderer/views/grid"]],
    ["renderer/views/grid", ["renderer/rule-library"]],
    ["app/projects/repository", ["app/projects/project"]],
    ["app/projects/project", ["templates/contracts"]],
  ]);
  assert.equal(transitive(graph).length, 2);
  graph.set("renderer/views/grid", ["renderer/player"]);
  graph.set("app/projects/project", ["editor/protocol"]);
  assert.deepEqual(transitive(graph), []);
  console.log(
    "Boundary self-test passed: " +
      pass.length +
      " allowed, " +
      fail.length +
      " denied, 7 import forms and transitive paths",
  );
}
const args = process.argv.slice(2);
if (args.length === 1 && args[0] === "--self-test") selfTest();
else if (
  (args.length === 1 && !args[0].startsWith("--")) ||
  (args.length === 2 && args[1] === "--final")
)
  scan(path.resolve(args[0]), args.includes("--final"));
else
  throw Error(
    "Usage: node check-boundaries.mjs --self-test | <source-root> [--final]",
  );
