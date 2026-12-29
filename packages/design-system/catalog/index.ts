import { groups, type Sample } from "./entries.ts";

export { groups, layoutSections, type Sample } from "./entries.ts";
export { aiSections } from "./ai-elements.ts";
export { type ComponentId } from "./descriptions.ts";
export { type Example } from "./sample.ts";
export { pageHeaderSample, switchSample } from "./configurable.ts";

export const samples = groups.flatMap((group) => group.items);
const byId = new Map<string, Sample>(samples.map((sample) => [sample.id, sample]));

// JSON consumers need category identifiers without walking the display sections.
export const getComponentCatalog = () => ({
  schemaVersion: 2 as const,
  components: groups.flatMap(({ id, title, sections }) =>
    sections.flatMap((section) =>
      section.items.map((item) => ({
        ...item,
        category: id,
        categoryTitle: title,
        section: section.title,
      })),
    ),
  ),
});

const previousIds = new Map<string, Sample["id"]>([
  ["model-picker", "model-selector"],
  ["page", "page-layout"],
  ["divider", "separator"],
  ["collection-page", "page-layout"],
  ["settings-page", "settings-section"],
  ["data-list", "selection-list"],
  ["loading-button", "button"],
  ["empty-state", "empty"],
  ["preview-choices", "segmented-control"],
]);

export function findSample(id: string | null) {
  if (!id) return undefined;
  return byId.get(previousIds.get(id) ?? id);
}

const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/[\s_-]/g, "")
    .replace(/(.)组件$/, "$1");

// Keep the old filters precise when only a few controls moved between groups.
const formerTitles: Record<string, string> = {
  layout: "布局",
  navigation: "导航",
  entry: "数据录入",
  forms: "数据录入",
  collections: "数据展示",
  display: "数据展示",
  overlays: "浮层",
};
const movedFrom: Partial<Record<Sample["id"], string>> = {
  "page-header": "导航",
  toolbar: "导航",
  pagination: "导航",
  section: "数据展示",
  "form-dialog": "浮层",
};
const wordsOf = (query: string) => query.trim().split(/\s+/).map(normalize).filter(Boolean);

export const matchingMember = (item: Sample, query: string) => {
  const key = normalize(query);
  return item.members.find((member) => normalize(member) === key);
};

// A named subcomponent may be demonstrated in a secondary scene. Resolve
// explicit terms before looking for imports shared by several scenes.
export function matchingExample(item: Sample, query: string) {
  const key = normalize(query);
  if (!key) return item.example;
  const scene = item.examples.find(({ id, title, keywords }) =>
    [id, title, ...keywords].some((value) => normalize(value) === key),
  );
  if (scene) return scene;
  const member = matchingMember(item, query);
  if (member && member !== item.name) {
    const used = new RegExp("\\b" + member + "\\b");
    return item.examples.find(({ code }) => used.test(code)) ?? item.example;
  }
  // A query like “表格 无权限” may include both a family name and a task.
  const words = wordsOf(query);
  for (const word of words) {
    const match = item.examples.find(({ title, keywords }) =>
      [title, ...keywords].some((value) => normalize(value) === word),
    );
    if (match) return match;
  }
  return item.example;
}

// Do not index the alternatives mentioned in avoidWhen.
const searchIndex = new Map<
  Sample,
  { text: string; category: string; formerTitle: string | undefined; section: string }
>();
for (const group of groups) {
  for (const section of group.sections) {
    for (const item of section.items) {
      const fields = [
        item.title,
        item.name,
        item.importPath,
        ...item.members,
        ...item.keywords,
        item.summary,
        item.whenToUse,
        ...item.examples.flatMap(({ source, title, keywords }) => [source ?? "", title, ...keywords]),
      ];
      searchIndex.set(item, {
        text: fields.map(normalize).join(" "),
        category: normalize(group.title),
        formerTitle: item.id === "badge" ? undefined : (movedFrom[item.id] ?? formerTitles[group.id]),
        section: normalize(section.title),
      });
    }
  }
}

export function filterSamples(groupTitle: string, query: string) {
  const words = wordsOf(query);
  return groups
    .map(({ title, items }) => ({
      title,
      items: items.filter((item) => {
        const index = searchIndex.get(item)!;
        if (groupTitle && groupTitle !== title && groupTitle !== index.formerTitle) return false;
        return words.every(
          (word) =>
            word === index.category ||
            word === index.formerTitle ||
            word === index.section ||
            index.text.includes(word),
        );
      }),
    }))
    .filter((group) => group.items.length);
}

// Enter opens the first result. Prefer exact names, the matching group,
// then visible titles and explicit task terms over incidental mentions.
export const searchSamples = (query: string) => {
  const key = normalize(query);
  const matches = filterSamples("", query).flatMap(({ items }) => items);
  if (!key) return matches;
  const rank = (item: Sample) => {
    if ([item.title, item.name, item.id].some((value) => normalize(value) === key)) return 16;
    if (matchingMember(item, query)) return 15;
    const index = searchIndex.get(item)!;
    const group = [index.category, index.section, index.formerTitle].includes(key);
    const title = normalize(item.title).includes(key);
    const task = item.keywords.some((word) => normalize(word) === key);
    const scene = item.examples.some(({ id, title, keywords }) =>
      [id, title, ...keywords].some((value) => normalize(value) === key),
    );
    return (group ? 8 : 0) + (title ? 4 : 0) + (task ? 2 : 0) + (scene ? 1 : 0);
  };
  return matches
    .map((item) => ({ item, rank: rank(item) }))
    .sort((a, b) => b.rank - a.rank)
    .map(({ item }) => item);
};
