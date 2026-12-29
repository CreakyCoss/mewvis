// Keep the copied examples small and independent of the lab's interactive data.
export function sample<const Id extends string>(
  id: Id,
  title: string,
  symbols: string,
  jsx: string,
  options: { extra?: string; keywords?: string; directory?: string; setup?: string; hint?: string } = {},
) {
  const name = symbols.split(", ")[0] ?? id;
  const path = (options.directory ?? "ui/") + id;
  const imports = "import { " + symbols + ' } from "design-system/components/' + path + '";';
  const code = [
    options.extra,
    imports,
    "\nexport function Example() {",
    ...(options.setup?.split("\n").map((line) => "  " + line) ?? []),
    "  return (",
    ...jsx.split("\n").map((line) => "    " + line),
    "  );",
    "}",
  ]
    .filter(Boolean)
    .join("\n");
  return { id, path, title, name, code, hint: options.hint ?? "", keywords: options.keywords ?? "" };
}
