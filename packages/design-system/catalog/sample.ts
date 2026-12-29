import { descriptions, type ComponentId } from "./descriptions.ts";

export type SampleOptions = {
  extra?: string;
  keywords?: string;
  directory?: string;
  setup?: string;
};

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
  const { exampleTitle, ...usage } = descriptions[id];
  const keywords = options.keywords?.split(/\s+/).filter(Boolean) ?? [];
  return { id, name, title, importPath, keywords, ...usage, example: { title: exampleTitle, code } };
}
