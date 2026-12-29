import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import ts from "typescript";
import {
  aiSections,
  filterSamples,
  matchingExample,
  matchingMember,
  searchSamples,
  findSample,
  groups,
  layoutSections,
  samples,
  getComponentCatalog,
  pageHeaderSample,
  switchSample,
} from "design-system/catalog";
import { layoutPatterns, patterns } from "../main/patterns/catalog.ts";
import { providers, sameProvider, validEndpoint } from "../main/patterns/providers.ts";
import { recipes } from "../main/patterns/recipes.ts";
import {
  examples,
  initialFilters,
  matches as matchesLibrary,
  sortLibraries,
  validateName,
} from "../main/patterns/libraries.ts";

test("every shared component module has exactly one catalog entry", async () => {
  const ui = new URL(".", import.meta.resolve("design-system/components/ui/button"));
  const files = (await readdir(new URL("../", ui), { recursive: true }))
    .filter((file) => file.endsWith(".tsx"))
    .map((path) => path.replaceAll("\\", "/"));
  assert.deepEqual(
    samples.map(({ importPath }) => importPath.replace("design-system/components/", "") + ".tsx").sort(),
    files.sort(),
  );
  assert.equal(new Set(samples.map((sample) => sample.id)).size, samples.length);
  assert.equal(new Set(samples.map((sample) => sample.title)).size, samples.length);
  assert.equal(new Set(groups.map((group) => group.title)).size, groups.length);
  assert.equal(new Set(groups.map((group) => group.id)).size, groups.length);
});

test("the public catalog exposes complete, serializable usage notes without lab dependencies", () => {
  const catalog = getComponentCatalog();
  assert.deepEqual(JSON.parse(JSON.stringify(catalog)), catalog);
  assert.equal(catalog.components.length, samples.length);
  for (const item of catalog.components) {
    for (const key of ["title", "name", "category", "categoryTitle", "summary", "whenToUse", "avoidWhen", "guidance"]) {
      assert.ok(item[key]?.trim(), item.id + "." + key);
    }
    assert.ok(Array.isArray(item.keywords));
    assert.ok(item.section.trim());
    assert.deepEqual(item.example, item.examples[0]);
    assert.equal(new Set(item.examples.map(({ id }) => id)).size, item.examples.length);
    for (const example of item.examples) {
      assert.ok(example.title.trim());
      assert.ok(example.code.includes('from "' + item.importPath + '"'), item.id + "/" + example.id);
      assert.doesNotMatch(example.code, /@mewvis|app-sdk|design-system-lab/);
    }
  }
  assert.deepEqual(pageHeaderSample(), findSample("page-header"));
  assert.deepEqual(switchSample(), findSample("switch"));
  assert.match(switchSample(true).example.code, / disabled /);
  assert.ok(filterSamples("", "自动保存").some(({ items }) => items.includes(findSample("switch"))));
});

test("families group tasks once and expose every exported control to search", () => {
  assert.deepEqual(
    groups.map(({ id }) => id),
    [
      "general",
      "layout",
      "navigation",
      "entry",
      "forms",
      "collections",
      "display",
      "feedback",
      "overlays",
      "ai-elements",
    ],
  );
  for (const group of groups) {
    assert.deepEqual(
      group.items,
      group.sections.flatMap(({ items }) => items),
    );
    assert.deepEqual(
      filterSamples(group.title, "").flatMap(({ items }) => items),
      group.items,
    );
    assert.ok(
      group.sections.every(({ items, title, description }) => title && description && items.length),
      group.id,
    );
    for (const item of group.items) {
      assert.ok(item.members.includes(item.name), item.name);
      for (const member of item.members) {
        assert.equal(searchSamples(member)[0], item, member);
        assert.equal(matchingMember(item, member), member);
      }
    }
  }
  for (const [query, component, scene] of [
    ["FieldSet", "field", "field-groups"],
    ["FieldError", "field", "field-validation"],
    ["FormActions", "form", "save-retry"],
    ["动态字段", "form", "repeatable-fields"],
    ["TableFooter", "table", "usage-table"],
    ["表格 无权限", "data-table", "table-states"],
    ["保存失败", "form", "save-retry"],
    ["错误提示", "field", "field-validation"],
    ["表单布局", "field", "field-layout"],
    ["表单", "form", "model-form"],
    ["列表", "selection-list", "model-list"],
    ["表格排序", "data-table", "model-table"],
  ]) {
    const item = searchSamples(query)[0];
    assert.equal(item?.id, component, query);
    assert.equal(matchingExample(item, query).id, scene, query);
  }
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
  for (const item of samples) {
    assert.equal(searchSamples(item.name)[0], item, item.name);
    assert.equal(searchSamples(item.title)[0], item, item.title);
  }
});

test("components are discoverable by purpose, API name and legacy search terms", () => {
  const find = (term, category = "") =>
    filterSamples(category, term).flatMap((group) => group.items.map(({ id }) => id));
  assert.deepEqual(find("Filter Bar"), ["collection-toolbar"]);
  assert.deepEqual(find("加载按钮 保存"), ["button"]);
  assert.deepEqual(find("LoadingButton"), ["button"]);
  assert.deepEqual(find("button loading"), ["button"]);
  assert.deepEqual(
    searchSamples("空状态").map(({ id }) => id),
    ["empty", "data-table"],
  );
  assert.deepEqual(find("空状态容器"), ["empty"]);
  assert.deepEqual(find("EmptyState"), ["empty"]);
  assert.deepEqual(find("PreviewChoices"), ["segmented-control"]);
  assert.deepEqual(find("SearchInput", "数据录入"), ["search-input"]);
  assert.deepEqual(find("表格", "数据展示"), ["table", "data-table"]);
  assert.deepEqual(find("分栏", "布局"), ["resizable", "split-view"]);
  assert.deepEqual(find("FormDialog", "浮层"), ["form-dialog"]);
  assert.deepEqual(find("Pagination", "导航"), ["pagination"]);
  assert.deepEqual(find("Pane", "导航"), []);
  assert.deepEqual(find("字段与校验"), ["field", "label"]);
  assert.equal(find("design-system/components/").length, samples.length);
  for (const item of samples) assert.ok(find(item.name).includes(item.id), item.name);
  for (const pattern of patterns) {
    for (const id of pattern.components) assert.ok(samples.some((item) => item.id === id));
    assert.ok(recipes[pattern.id]);
  }
});

test("all AI patterns have independent, SDK-free imports, search terms and examples", () => {
  const group = groups.find((entry) => entry.id === "ai-elements");
  assert.equal(group.title, "AI Elements");
  assert.deepEqual(
    group.items,
    aiSections.flatMap((section) => section.items),
  );
  const expected = [
    "chat",
    "message",
    "prompt-input",
    "model-selector",
    "suggestion",
    "context",
    "reasoning",
    "chain-of-thought",
    "tool",
    "confirmation",
    "checkpoint",
    "plan",
    "task",
    "queue",
    "subagent",
    "inline-citation",
    "sources",
    "file-tree",
    "terminal",
    "stack-trace",
    "test-results",
  ];
  const patterns = group.items.filter((item) => item.importPath.startsWith("design-system/components/ai-elements/"));
  assert.deepEqual(patterns.map((item) => item.id).sort(), expected.sort());
  for (const {
    id,
    importPath,
    example: { code },
  } of group.items) {
    assert.ok(code.includes(importPath), id);
    assert.doesNotMatch(code, /app-sdk|chat-contracts|@mewvis/);
  }
  assert.equal(findSample("model-picker"), findSample("model-selector"));
  for (const term of ["Model Picker", "ModelSelector", "模型选择器"]) {
    assert.deepEqual(
      filterSamples(group.title, term).flatMap((g) => g.items.map((item) => item.id)),
      ["model-selector"],
    );
  }
});

test("functional layouts are grouped by task and used in working examples", () => {
  const layout = groups.find((group) => group.id === "layout");
  assert.equal(layout.title, "布局与页面结构");
  assert.deepEqual(
    layout.items,
    layoutSections.flatMap((section) => section.items),
  );
  assert.ok(layoutSections.every((section) => section.items.length && section.description));
  assert.equal(new Set(patterns.map((pattern) => pattern.id)).size, patterns.length);
  for (const pattern of patterns) {
    assert.equal(pattern.scenarios[0], "normal");
    assert.equal(new Set(pattern.components).size, pattern.components.length);
  }
  const uses = (id) => patterns.filter((pattern) => pattern.components.includes(id)).map((pattern) => pattern.id);
  assert.deepEqual(
    layoutSections.map((section) => section.title),
    ["区域组合", "基础布局", "区域标题与操作", "可选组合"],
  );
  assert.deepEqual(
    layoutSections[0].items.map((item) => item.id),
    ["pane"],
  );
  assert.deepEqual(
    layoutSections.at(-1).items.map((item) => item.id),
    ["page-layout", "split-view"],
  );
  assert.ok(layoutSections[1].items.some((item) => item.id === "resizable"));
  assert.ok(!layout.items.some((item) => item.id.startsWith("settings-")));
  assert.deepEqual(
    layoutPatterns.map(({ title, scene }) => [title, scene]),
    [
      ["管理列表", "应用管理"],
      ["卡片浏览", "智能体"],
      ["分组设置", "外观"],
      ["主从编辑", "模型设置"],
    ],
  );
  for (const pattern of layoutPatterns) {
    assert.ok(uses("page-layout").includes(pattern.id));
    assert.ok(uses("page-header").includes(pattern.id));
    assert.ok(recipes[pattern.id].includes("<Page "));
    assert.ok(!pattern.components.includes("status-bar"));
  }
  assert.deepEqual(uses("settings-section"), ["appearance"]);
  assert.deepEqual(uses("split-view"), ["models", "split"]);
  assert.ok(uses("selection-list").includes("applications"));
  assert.ok(uses("grid").includes("agents"));
  assert.deepEqual(uses("descriptions"), ["detail"]);
  for (const [word, id] of [
    ["Flex", "flex"],
    ["Divider", "separator"],
    ["DataList", "selection-list"],
    ["SelectionList", "selection-list"],
    ["Master", "split-view"],
    ["Dropzone", "file-upload"],
    ["Result", "empty"],
    ["FormActions", "form"],
  ]) {
    assert.ok(filterSamples("", word).some((group) => group.items.some((item) => item.id === id)));
  }
});

test("previous links open the same detail as the current component id", () => {
  for (const [oldId, id] of [
    ["loading-button", "button"],
    ["empty-state", "empty"],
    ["preview-choices", "segmented-control"],
    ["collection-page", "page-layout"],
    ["settings-page", "settings-section"],
    ["page", "page-layout"],
    ["data-list", "selection-list"],
    ["divider", "separator"],
  ]) {
    assert.equal(findSample(oldId)?.id, id);
    assert.equal(findSample(oldId), findSample(id));
    assert.ok(!samples.some((item) => item.id === oldId));
  }
  assert.equal(findSample(null), undefined);
  assert.equal(findSample("unrecognized"), undefined);
});

test("model drafts compare edited rows and accept only HTTP service addresses without embedded credentials", () => {
  const item = providers[0];
  assert.ok(providers.every((provider) => validEndpoint(provider.endpoint)));
  for (const value of ["", "localhost", "file:///tmp/demo", "https://name:secret@host.test"]) {
    assert.equal(validEndpoint(value), false);
  }
  assert.ok(sameProvider(item, structuredClone(item)));
  for (const patch of [
    { name: "测试" },
    { enabled: false },
    { endpoint: "https://host.test/" },
    { credential: "无需密钥" },
    { models: item.models.slice(1) },
    { models: item.models.map((model) => ({ ...model, type: "语音" })) },
  ])
    assert.ok(!sameProvider(item, { ...item, ...patch }));
});

test("page data filters descriptions, keeps stable identities and validates trimmed names", () => {
  const matches = (patch) =>
    examples.filter((item) => matchesLibrary(item, { ...initialFilters, ...patch })).map((row) => row.id);
  assert.deepEqual(matches({ query: "  技术文档 " }), [4]);
  assert.deepEqual(matches({ scope: "team", favorites: true }), [1]);
  assert.deepEqual(matches({ scope: "personal", favorites: true }), [3]);
  const byCount = sortLibraries(examples, { column: "documents", direction: "ascending" });
  assert.deepEqual(
    byCount.map((row) => row.id),
    [6, 3, 2, 5, 4, 1],
  );
  assert.deepEqual(
    examples.map((row) => row.id),
    [1, 2, 3, 4, 5, 6],
  );
  assert.match(validateName("   ", examples), /请输入/);
  assert.match(validateName(" 写作灵感 ", examples), /同名/);
  assert.equal(validateName(" 写作灵感 ", examples, 3), "");
});

test("every copied component and page example typechecks independently against public package paths", () => {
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
    samples.flatMap(({ id, examples }) =>
      examples.map(({ id: scene, code }) => [
        fileURLToPath(new URL("./" + id + "-" + scene + ".tsx", import.meta.url)),
        code,
      ]),
    ),
  );
  for (const actions of [true, false])
    for (const toolbar of [true, false]) {
      const { code } = pageHeaderSample({ actions, toolbar }).example;
      assert.equal(code.includes("actions={"), actions);
      assert.equal(code.includes("toolbar={"), toolbar);
      sources.set(fileURLToPath(new URL("./header-" + actions + "-" + toolbar + ".tsx", import.meta.url)), code);
    }
  sources.set(fileURLToPath(new URL("./switch-disabled.tsx", import.meta.url)), switchSample(true).example.code);
  for (const [id, code] of Object.entries(recipes)) {
    sources.set(fileURLToPath(new URL("./pattern-" + id + ".tsx", import.meta.url)), code);
  }
  for (const code of sources.values()) {
    assert.doesNotMatch(code, /from ["']\./);
    assert.doesNotMatch(code, /\bfunction\s/);
    assert.match(code, /export const \w+ = \(\) =>/);
  }
  const host = ts.createCompilerHost(options);
  const readFile = host.readFile;
  host.readFile = (file) => sources.get(file) ?? readFile(file);
  const program = ts.createProgram([...sources.keys()], options, host);
  const errors = ts.getPreEmitDiagnostics(program);
  assert.equal(ts.formatDiagnostics(errors, host), "");
});
