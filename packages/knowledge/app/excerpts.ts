import type { KnowledgeSearchHit } from "@mewvis/knowledge-sdk";
import { keywordQuery, tokens } from "@mewvis/knowledge-service/keyword";

const maxFocus = 200;
const targetLength = 240;
const maxLength = 400;

type Range = { start: number; end: number };
type Passage = Range & { heading: boolean };

// Offsets always refer to the original Unicode code points, never normalized search text.
function passages(chars: string[]) {
  const parts: Passage[] = [];
  const singleParagraph = !chars.includes("\n");
  let start = 0;
  while (start < chars.length) {
    if (!chars[start]!.trim()) {
      start++;
      continue;
    }
    let end = start;
    let boundary = 0;
    while (
      end < chars.length &&
      chars[end] !== "\n" &&
      end - start < maxFocus
    ) {
      if (
        /[。！？!?；;]/.test(chars[end]!) ||
        (chars[end] === "." && chars[end + 1] === " ")
      )
        boundary = end + 1;
      end++;
      // A short one-line file can still contain many independent sentences.
      if (singleParagraph && boundary === end) break;
    }
    const cut = end < chars.length && chars[end] !== "\n";
    if (cut && boundary) end = boundary;
    const line = chars.slice(start, end).join("").trimEnd();
    parts.push({
      start,
      end: start + Array.from(line).length,
      heading:
        !cut &&
        (/^#{1,6}\s/.test(line) ||
          (line.length <= 28 && !/[。！？!?；;，,、….”」]$/.test(line))),
    });
    // Overlap only hard cuts, so an identifier at a window edge is still found.
    start = cut && !boundary ? end - 40 : end;
  }
  return parts;
}

/** Keep the text and source offsets in sync, including when reading a saved chat citation. */
export function focusedEvidence(
  hit: KnowledgeSearchHit,
  focus?: Range,
): KnowledgeSearchHit {
  const range = hit.location?.characters;
  if (!focus || !range) return hit;
  if (
    focus.start < range.start ||
    focus.end > range.end ||
    focus.start >= focus.end
  )
    throw new Error("引用位置无效");
  return {
    ...hit,
    text: Array.from(hit.text)
      .slice(focus.start - range.start, focus.end - range.start)
      .join(""),
    location: { ...hit.location, characters: focus },
  };
}

/** Use the same passage for the search result preview and the reader. */
export function createSearchEvidence(query: string) {
  const select = createExcerptSelector(query);
  return (hit: KnowledgeSearchHit) => {
    if (!hit.documentId || !hit.location?.characters) return hit;
    const { characters, focus, lines } = select(hit);
    if (!characters) return hit;
    const evidence = focusedEvidence(hit, focus ?? characters);
    return lines
      ? { ...evidence, location: { ...evidence.location, lines } }
      : evidence;
  };
}

/** Select one continuous citation and a more precise highlight within it. */
export function createExcerptSelector(input: string) {
  const { terms } = keywordQuery(input);
  const phrase = input
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[?？]+$/, "");
  return (hit: KnowledgeSearchHit) => {
    const chars = Array.from(hit.text);
    const parts = passages(chars);
    let best = 0;
    let bestEnd = 0;
    let high = 0;
    for (const [index, part] of parts.entries()) {
      const text = chars.slice(part.start, part.end).join("");
      const words = new Set(tokens(text));
      const headingMatch =
        part.heading && terms.some((term) => words.has(term));
      // Short headings often contain the subject while the following line has the answer.
      const next = parts[index + 1];
      const pair =
        headingMatch &&
        next &&
        !next.heading &&
        next.end - part.start <= maxLength;
      if (pair) {
        const body = new Set(
          tokens(chars.slice(next.start, next.end).join("")),
        );
        // Let the answer stand on its own when the heading adds no search terms.
        if (!terms.some((term) => words.has(term) && !body.has(term))) continue;
        for (const term of body) words.add(term);
      }
      const matched = terms.filter((term) => words.has(term)).length;
      const exact =
        matched &&
        phrase &&
        text.normalize("NFKC").toLowerCase().includes(phrase);
      const score = matched + (exact ? terms.length : 0) + (pair ? 0.5 : 0);
      if (score > high) {
        best = index;
        bestEnd = pair ? index + 1 : index;
        high = score;
      }
    }

    let first = best,
      last = bestEnd;
    const anchor = parts[best];
    if (!anchor)
      return {
        text: "",
        lines: undefined,
        characters: undefined,
        focus: undefined,
      };
    const core = { start: anchor.start, end: parts[last]!.end };
    while (parts[last]!.end - parts[first]!.start < targetLength) {
      const before = parts[first - 1],
        after = parts[last + 1];
      const left =
        before &&
        (!high || !parts[first]!.heading) &&
        parts[last]!.end - before.start <= maxLength;
      const right =
        after &&
        (!high || !after.heading) &&
        after.end - parts[first]!.start <= maxLength;
      if (!left && !right) break;
      if (
        left &&
        (!right ||
          core.start - parts[first]!.start <= parts[last]!.end - core.end)
      )
        first--;
      else last++;
    }
    const start = parts[first]!.start,
      end = parts[last]!.end;
    const source = hit.location?.characters;
    const offset =
      source && source.end - source.start === chars.length
        ? source.start
        : undefined;
    const shift = (range: Range) =>
      offset === undefined
        ? undefined
        : { start: offset + range.start, end: offset + range.end };
    const focus =
      high && (start !== core.start || end !== core.end)
        ? shift(core)
        : undefined;
    let lines = hit.location?.lines;
    if (lines) {
      const lineAt = (i: number) =>
        chars.slice(0, i).filter((c) => c === "\n").length;
      if (lines.end - lines.start === lineAt(chars.length)) {
        lines = {
          start: lines.start + lineAt(focus ? core.start : start),
          end: lines.start + lineAt(focus ? core.end : end),
        };
      }
    }
    return {
      text: chars.slice(start, end).join(""),
      lines,
      characters: shift({ start, end }),
      focus,
    };
  };
}
