import { descriptions, type ComponentId } from "./descriptions.ts";
import { exampleSources, members } from "./generated.ts";

type Source = keyof typeof exampleSources;
export type Example = {
  id: string;
  title: string;
  code: string;
  keywords: string[];
  source?: Source;
};
type Examples = [Example, ...Example[]];

export type SampleOptions = {
  extra?: string;
  keywords?: string;
  directory?: string;
  setup?: string;
};

const words = (value?: string) => value?.split(/\s+/).filter(Boolean) ?? [];

function describe<const Id extends ComponentId>(
  id: Id,
  title: string,
  name: string,
  importPath: string,
  keywords: string[],
  examples: Examples,
) {
  const details = descriptions[id];
  const { summary, whenToUse, avoidWhen, guidance } = details;
  return {
    id,
    title,
    name,
    importPath,
    keywords,
    summary,
    whenToUse,
    avoidWhen,
    guidance,
    ...("responsibilities" in details && { responsibilities: details.responsibilities }),
    members: members[id] ?? [name],
    example: examples[0],
    examples,
  };
}

// Each scene is a standalone module. The lab imports the compiled component
// by the same source key that the catalog uses for its copyable text.
export function illustrated<const Id extends ComponentId>(
  id: Id,
  title: string,
  name: string,
  directory: string,
  keywords: string,
  first: Source,
  ...others: [source: Source, title: string, keywords?: string][]
) {
  const scene = (source: Source, title: string, terms?: string): Example => ({
    id: source,
    source,
    title,
    keywords: words(terms),
    code: exampleSources[source],
  });
  return describe(id, title, name, "design-system/components/" + directory + id, words(keywords), [
    scene(first, descriptions[id].exampleTitle),
    ...others.map(([source, label, terms]) => scene(source, label, terms)),
  ]);
}

// Snippets stay plain text. Reading a component description never loads its React module.
export function sample<const Id extends ComponentId>(
  id: Id,
  title: string,
  symbols: string,
  jsx: string,
  options: SampleOptions = {},
) {
  const name = symbols.split(", ")[0] ?? id;
  const importPath = "design-system/components/" + (options.directory ?? "ui/") + id;
  const imports = `import { ${symbols} } from "${importPath}";`;
  const code = [
    options.extra,
    imports,
    "\nexport const Example = () => {",
    ...(options.setup?.split("\n").map((line) => "  " + line) ?? []),
    "  return (",
    ...jsx.split("\n").map((line) => "    " + line),
    "  );",
    "};",
  ]
    .filter(Boolean)
    .join("\n");
  return describe(id, title, name, importPath, words(options.keywords), [
    { id: "default", title: descriptions[id].exampleTitle, code, keywords: [] },
  ]);
}
