import { keywordQuery, tokens } from "@mewvis/knowledge-service/keyword";
import { sampleDocuments } from "./sample-documents.js";

export const sampleQueries = [
  "灰度发布要观察多久？",
  "差旅报销需要哪些凭证？",
  "年假有几天？",
  "KB-403",
  "今天天气怎么样？",
];

// Each short sample fits in one chunk. Keep the index local to the open dialog.
export function createSampleSearch() {
  const index = sampleDocuments.map((doc) => {
    const title = tokens(doc.title);
    const body = tokens(doc.sections.flat().join("\n"));
    const frequency = new Map<string, number>();
    for (const word of title)
      frequency.set(word, (frequency.get(word) ?? 0) + 3);
    for (const word of body)
      frequency.set(word, (frequency.get(word) ?? 0) + 1);
    return {
      doc,
      title: title.join(" "),
      body: body.join(" "),
      length: title.length + body.length,
      frequency,
    };
  });
  const average =
    index.reduce((sum, row) => sum + row.length, 0) / index.length;
  return (input: string) => {
    if (!input.trim()) return { hits: sampleDocuments, terms: [] };
    const query = keywordQuery(input);
    // BM25 with the same title weight and length normalization as the built-in FTS index.
    const weights = query.terms.map((term) => {
      const count = index.filter((row) => row.frequency.has(term)).length;
      const idf = Math.log((index.length - count + 0.5) / (count + 0.5));
      return { term, idf: Math.max(1e-6, idf) };
    });
    const ranked = index.flatMap((row) => {
      const normalization = 1.2 * (0.25 + (0.75 * row.length) / average);
      let score = 0;
      for (const { term, idf } of weights) {
        const n = row.frequency.get(term) ?? 0;
        score += (idf * n * 2.2) / (n + normalization);
      }
      return score > 0 && query.accepts(row.title, row.body)
        ? [{ doc: row.doc, score }]
        : [];
    });
    // Highlight a complete identifier instead of the shared prefix of every error code.
    const code = input
      .normalize("NFKC")
      .match(/\b[a-z]+-\d+\b/i)?.[0]
      .toLowerCase();
    const terms = code
      ? [code, ...query.terms.filter((term) => !code.split("-").includes(term))]
      : query.terms;
    return {
      terms,
      hits: ranked.sort((a, b) => b.score - a.score).map((row) => row.doc),
    };
  };
}
