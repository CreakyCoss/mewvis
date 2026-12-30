import { open, stat } from "node:fs/promises";
import { extname } from "node:path";
import { root, safePath } from "../../infrastructure/filesystem/paths.js";

const IMAGE_LIMITS = { icon: 256 * 1024, cover: 1024 * 1024 };
const MIME_TYPES: Record<string, string> = {
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

export function applicationImageEntry(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    !value.startsWith("./") ||
    value.includes("\0") ||
    value.includes("\\") ||
    value.split(/[\\/]/).includes("..") ||
    !Object.hasOwn(MIME_TYPES, extname(value).toLowerCase())
  )
    return null;
  return value;
}

/** A missing or invalid image should never prevent an application from launching. */
export async function readApplicationImage(
  packageRoot: string,
  entry: unknown,
  kind: keyof typeof IMAGE_LIMITS,
): Promise<string | null> {
  const image = applicationImageEntry(entry);
  if (!image) return null;
  const limit = IMAGE_LIMITS[kind];
  const mime = MIME_TYPES[extname(image).toLowerCase()];
  try {
    const path = await safePath(await root(packageRoot), image);
    if (!(await stat(path)).isFile()) return null;
    const file = await open(path, "r");
    try {
      const metadata = await file.stat();
      if (!metadata.isFile() || metadata.size === 0 || metadata.size > limit)
        return null;
      // Bound the read even if the file grows after stat().
      const buffer = Buffer.alloc(metadata.size + 1);
      const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
      if (bytesRead !== metadata.size) return null;
      return `data:${mime};base64,${buffer.subarray(0, bytesRead).toString("base64")}`;
    } finally {
      await file.close();
    }
  } catch {
    return null;
  }
}
