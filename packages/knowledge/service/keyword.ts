const cjk =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+/gu;
/** Keep the published CJK index format, including single characters for short lookups. */
export function tokens(text: string): string[] {
  const expanded = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(cjk, (run) => {
      const chars = Array.from(run),
        words: string[] = [];
      for (let i = 0; i < chars.length; i++) {
        words.push(chars[i]!);
        if (i + 1 < chars.length) words.push(chars[i]! + chars[i + 1]!);
      }
      return ` ${words.join(" ")} `;
    });
  return expanded.match(/[\p{L}\p{N}_]+/gu) ?? [];
}

const segmenter = new Intl.Segmenter("zh", { granularity: "word" });
const singleCjk =
  /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]$/u;
const fillers = new Set([
  ..."的了是在和与我你有吗呢",
  ..."请问 我想 一下 如何 怎样 什么 怎么 为什么 哪些 多少 哪里".split(" "),
  ..."几个 几天 几次 几点".split(" "),
  ..."the a an how what is are do does i to of for and".split(" "),
]);

export function keywordQuery(input: string) {
  const text = input.normalize("NFKC").trim().toLowerCase();
  // Remove whole words only: dropping 请 inside 申请 would destroy the search term.
  const cleaned = Array.from(segmenter.segment(text), ({ segment }) =>
    fillers.has(segment) ? " " : segment,
  ).join("");
  // A shared character (天气 / 天数) is not evidence for a longer question.
  // Preserve deliberate single-character searches and short identifiers.
  const candidates = /^[\p{L}\p{N}]$/u.test(text)
    ? [text]
    : tokens(cleaned).filter((term) => !singleCjk.test(term));
  const terms = [...new Set(candidates)].slice(0, 64);
  const required = Math.min(3, Math.floor(terms.length / 2) + 1);

  return {
    terms,
    /** Check coverage after the candidate has matched at least one term. */
    accepts(titleTokens: string, bodyTokens: string) {
      // Reuse indexed terms. A title match adds one vote, regardless of repetitions.
      if (terms.length === 1) return true;
      const title = new Set(titleTokens.split(" "));
      const titleMatches = terms.filter((term) => title.has(term)).length;
      const votes = titleMatches ? titleMatches + 1 : 0;
      if (votes >= required) return true;
      const body = new Set(bodyTokens.split(" "));
      const extra = terms.filter((term) => !title.has(term) && body.has(term));
      return votes + extra.length >= required;
    },
  };
}
