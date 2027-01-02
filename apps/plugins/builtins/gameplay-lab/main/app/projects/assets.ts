import {
  isObject,
  type AssetUse,
  type Diagnostic,
} from "../../editor/protocol";
import { ProjectError, type Asset, type ProjectAsset } from "./project";

export function checkManifest(input: unknown): asserts input is ProjectAsset[] {
  if (!Array.isArray(input))
    throw new ProjectError("FORMAT", "缺少项目资源清单");
  const ids = new Set<string>(),
    paths = new Map<string, string>();
  for (const entry of input) {
    if (
      !isObject(entry) ||
      Object.keys(entry).length !== 3 ||
      typeof entry.id !== "string" ||
      !entry.id.trim() ||
      typeof entry.path !== "string" ||
      typeof entry.type !== "string" ||
      !/^[^\s/]+\/[^\s/]+$/.test(entry.type) ||
      !/^assets\/[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9]+)?$/.test(entry.path)
    )
      throw new ProjectError(
        "ASSET_PATH",
        "资源清单无效，请使用项目 assets 目录中的文件。",
      );
    if (
      ids.has(entry.id) ||
      (paths.has(entry.path) && paths.get(entry.path) !== entry.type)
    )
      throw new ProjectError(
        "ASSET_CONFLICT",
        "资源标识重复或文件类型冲突 · " + entry.id,
      );
    ids.add(entry.id);
    paths.set(entry.path, entry.type);
  }
}
export function assetIssues(
  uses: AssetUse[],
  assets: readonly Asset[],
): Diagnostic[] {
  const available = new Set(assets.filter((a) => a.blob).map((a) => a.id));
  return uses
    .filter((u) => !available.has(u.id))
    .map((u) => ({
      code: "ASSET_UNAVAILABLE",
      message: "找不到资源 · " + u.id,
      path: u.path,
      severity: u.required ? "error" : "warning",
      blocks: u.required ? ["play"] : [],
    }));
}
export function newAsset(id: string, blob: Blob): Asset {
  const type = blob.type || "application/octet-stream";
  const ext = type.split("/")[1];
  const path =
    "assets/" +
    crypto.randomUUID().replaceAll("-", "") +
    (/^[a-z0-9]{1,10}$/.test(ext) ? "." + ext : "");
  return Object.freeze({ id, blob, type, path });
}
export function manifest(assets: readonly Asset[]): ProjectAsset[] {
  return assets.map(({ id, type, path }) => ({ id, type, path }));
}
export async function sameBytes(blob: Blob, bytes: Uint8Array) {
  if (blob.size !== bytes.byteLength) return false;
  const b = new Uint8Array(await blob.arrayBuffer());
  return b.every((v, i) => v === bytes[i]);
}
export function assetReader(assets: readonly Asset[]) {
  const cache = new Map<Blob, { uses: number; url: string }>();
  return {
    async acquire(id: string, signal: AbortSignal) {
      signal.throwIfAborted();
      const blob = assets.find((a) => a.id === id)?.blob;
      if (!blob) throw new ProjectError("MISSING_ASSET", "资源不可用 · " + id);
      const item = cache.get(blob) ?? {
        uses: 0,
        url: URL.createObjectURL(blob),
      };
      item.uses++;
      cache.set(blob, item);
      let released = false;
      function release() {
        if (released) return;
        released = true;
        signal.removeEventListener("abort", release);
        if (!--item.uses) {
          URL.revokeObjectURL(item.url);
          cache.delete(blob!);
        }
      }
      signal.addEventListener("abort", release, { once: true });
      return { url: item.url, release };
    },
  };
}
