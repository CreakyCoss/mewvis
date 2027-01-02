import { productId } from "@mewvis/product-config";

export const tools = {
  catalog: productId("_docs_catalog"),
  read: productId("_docs_read"),
  search: productId("_docs_search"),
};

export type Entry = { id: string; title: string; group: string; depth: number };
export type Catalog = { title: string; language: string; entries: Entry[] };
export type Page = Entry & {
  html: string;
  headings: { id: string; title: string; level: number }[];
};
export type Search = {
  total: number;
  results: (Omit<Entry, "depth"> & { excerpt: string })[];
};
