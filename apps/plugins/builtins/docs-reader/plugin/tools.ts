import { defineTool } from "@mewvis/plugin-sdk";
import { APP_DISPLAY_NAME } from "@mewvis/product-config";
import book from "../../../../../docs/.generated/book.json";
import { tools } from "../main/contracts";
import { createLibrary } from "../main/server/library";

const library = createLibrary(book);
type Schema = Record<string, unknown>;
const string = { type: "string" };
const object = (properties: Schema) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const array = (items: Schema) => ({ type: "array", items });
const entry = { id: string, title: string, group: string, depth: { type: "integer" } };
const output = (schema: Schema) => ({
  schema,
  render: (_args: unknown, value: unknown) => [{ type: "text", text: JSON.stringify(value) }],
});

export default [
  defineTool({
    risk: "low",
    name: tools.catalog,
    description: `列出 ${APP_DISPLAY_NAME} 中文文档的章节与页面。`,
    parameters: object({}),
    output: output(object({ title: string, language: string, entries: array(object(entry)) })),
    execute: () => library.catalog(),
  }),
  defineTool({
    risk: "low",
    name: tools.read,
    description: `读取目录中的一篇 ${APP_DISPLAY_NAME} 中文文档。`,
    parameters: object({ id: { ...string, minLength: 1, maxLength: 240 } }),
    output: output(
      object({
        ...entry,
        html: string,
        headings: array(object({ id: string, title: string, level: { type: "integer" } })),
      }),
    ),
    execute: (args) => library.read((args as { id: string }).id),
  }),
  defineTool({
    risk: "low",
    name: tools.search,
    description: `全文搜索 ${APP_DISPLAY_NAME} 中文文档，最多返回 30 项。`,
    parameters: object({ query: { ...string, maxLength: 200 } }),
    output: output(
      object({
        total: { type: "integer" },
        results: array(object({ id: string, title: string, group: string, excerpt: string })),
      }),
    ),
    execute: (args) => library.search((args as { query: string }).query),
  }),
];
