import {
  KnowledgeError,
  type ConfigurationField,
  type KnowledgeMetadata,
} from "@mewvis/knowledge-sdk";

function invalid(message: string): never {
  throw new KnowledgeError({ code: "INVALID_ARGUMENT", message });
}

/** The SDK already validated the shape. Apply the browser transport policy to every URL. */
export function checkBrowserAddresses(
  field: ConfigurationField,
  value: unknown,
): void {
  if (value === undefined) return;
  if (field.type === "object") {
    for (const [key, child] of Object.entries(field.properties))
      checkBrowserAddresses(child, (value as KnowledgeMetadata)[key]);
  } else if (field.type === "array" && Array.isArray(value)) {
    for (const entry of value) checkBrowserAddresses(field.items, entry);
  } else if (field.type === "string" && field.format === "uri") {
    const url = new URL(value as string);
    if (
      url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
      )
    )
      invalid("本机可用 HTTP，远端请使用 HTTPS。");
  }
}
