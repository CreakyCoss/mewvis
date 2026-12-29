import { groups, type Sample } from "./entries.ts";

export { groups, layoutSections, type Sample } from "./entries.ts";
export { aiSections } from "./ai-elements.ts";
export { type ComponentId } from "./descriptions.ts";
export { pageHeaderSample, switchSample } from "./configurable.ts";

export const samples = groups.flatMap((group) => group.items);
const byId = new Map<string, Sample>(samples.map((sample) => [sample.id, sample]));

// JSON consumers need category identifiers without walking the display sections.
export const getComponentCatalog = () => ({
  schemaVersion: 2 as const,
  components: groups.flatMap(({ id, title, items }) =>
    items.map((item) => ({ ...item, category: id, categoryTitle: title })),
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

const normalize = (value: string) => value.toLowerCase().replace(/[\s_-]/g, "");

// Do not index the alternatives mentioned in avoidWhen.
const searchIndex = new Map<Sample, string>();
for (const group of groups) {
  for (const item of group.items) {
    const fields = [
      group.title,
      item.title,
      item.name,
      item.importPath,
      ...item.keywords,
      item.summary,
      item.whenToUse,
      item.example.title,
    ];
    searchIndex.set(item, fields.map(normalize).join(" "));
  }
}

export function filterSamples(groupTitle: string, query: string) {
  const words = query.trim().split(/\s+/).map(normalize).filter(Boolean);
  return groups
    .filter((group) => !groupTitle || group.title === groupTitle)
    .map(({ title, items }) => ({
      title,
      items: items.filter((item) => words.every((word) => searchIndex.get(item)!.includes(word))),
    }))
    .filter((group) => group.items.length);
}

// Enter opens the first result. An exact component name wins over a mention
// of that name in the description of another component.
export const searchSamples = (query: string) => {
  const key = normalize(query);
  const exact = (sample: Sample) => [sample.title, sample.name, sample.id].some((value) => normalize(value) === key);
  const matches = filterSamples("", query).flatMap(({ items }) => items);
  return matches.sort((a, b) => Number(exact(b)) - Number(exact(a)));
};
