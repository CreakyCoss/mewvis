import type { KnowledgeSearchHit } from "@mewvis/knowledge-sdk";

/** Fuse rank positions rather than incomparable BM25 and cosine values. */
export function reciprocalRankFusion(
  keyword: readonly KnowledgeSearchHit[],
  vector: readonly KnowledgeSearchHit[],
): KnowledgeSearchHit[] {
  const merged = new Map<string, { hit: KnowledgeSearchHit; score: number }>();
  for (const ranking of [keyword, vector])
    ranking.forEach((hit, index) => {
      const item = merged.get(hit.id) ?? { hit, score: 0 };
      item.score += 1 / (60 + index + 1);
      merged.set(hit.id, item);
    });
  return [...merged.values()]
    .sort((a, b) => b.score - a.score || a.hit.id.localeCompare(b.hit.id))
    .map(({ hit, score }) => ({
      ...hit,
      score: { value: score, kind: "rank", higherIsBetter: true },
    }));
}

/** Keep the highest-ranked original span, preserving separate sources and exact citation offsets. */
export function distinctHits(
  ranked: readonly KnowledgeSearchHit[],
  limit: number,
) {
  const kept: KnowledgeSearchHit[] = [];
  for (const item of ranked) {
    const span = item.location?.characters;
    const duplicate = kept.some((other) => {
      if (
        item.knowledgeBaseId !== other.knowledgeBaseId ||
        item.documentId !== other.documentId
      )
        return false;
      if (item.text === other.text) return true;
      const prev = other.location?.characters;
      if (!span || !prev) return false;
      const common =
        Math.min(span.end, prev.end) - Math.max(span.start, prev.start);
      return (
        common >= 0.8 * Math.max(span.end - span.start, prev.end - prev.start)
      );
    });
    if (!duplicate) kept.push(item);
    if (kept.length === limit) break;
  }
  return kept;
}
