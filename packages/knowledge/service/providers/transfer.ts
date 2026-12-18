import * as s from "@mewvis/knowledge-sdk/validation";
/** Exact origins for direct, short-lived transfers. Used in CSP as well as the service. */
const transferOrigins = s.array(
  s.refine(s.text, (value) => {
    try {
      const url = new URL(value);
      return (
        value === url.origin &&
        /^[a-z0-9.\-:\[\]]+$/.test(url.host) &&
        (url.protocol === "https:" ||
          (url.protocol === "http:" &&
            ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)))
      );
    } catch {
      return false;
    }
  }),
  0,
  true,
);

export function parseKnowledgeTransferOrigins(
  value: unknown,
): readonly string[] {
  const origins = s.copyJson(value, "INVALID_ARGUMENT");
  transferOrigins.check(origins, "transferOrigins", "INVALID_ARGUMENT");
  return s.freeze(origins) as readonly string[];
}
