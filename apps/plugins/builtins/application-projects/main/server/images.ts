import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat, mkdir, open, realpath, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  PROJECT_IMAGE_LIMITS,
  type ImageKind,
  type ImagePresets,
  type ProjectImages,
} from "../contracts.js";
import { directory, errorCode } from "./files.js";
import presets from "./generated/presets.js";

export const imagePresets: ImagePresets = presets;
const kinds = ["icon", "cover"] as const;
const mimeTypes = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  svg: "image/svg+xml",
};
type Extension = keyof typeof mimeTypes;
type Asset = { bytes: Buffer; ref: string };
const label = (kind: ImageKind) => (kind === "icon" ? "图标" : "封面");
const fileRef = (kind: ImageKind, bytes: Buffer, ext: Extension) =>
  `./assets/${kind}-${createHash("sha256").update(bytes).digest("hex").slice(0, 16)}.${ext}`;

function extension(kind: ImageKind, ref: unknown): Extension | undefined {
  if (typeof ref !== "string") return;
  const match =
    /^\.\/assets\/(icon|cover)-[0-9a-f]{16}\.(png|jpg|webp|svg)$/.exec(ref);
  if (match?.[1] === kind) return match[2] as Extension;
  const local = /^\.\/assets\/[\w-][\w.-]*\.(png|jpe?g|webp|svg)$/.exec(ref);
  if (local) return local[1] === "jpeg" ? "jpg" : (local[1] as Extension);
}

export function imagePaths(record: ProjectImages): ProjectImages {
  const paths: ProjectImages = {};
  for (const kind of kinds) {
    if (extension(kind, record[kind])) paths[kind] = record[kind];
  }
  return paths;
}

function prepare(kind: ImageKind, value: unknown): Asset {
  const limit = PROJECT_IMAGE_LIMITS[kind];
  const invalid = () => new Error(`请为${label(kind)}选择预设或上传有效图片。`);
  if (typeof value !== "string" || value.length > Math.ceil(limit / 3) * 4 + 32)
    throw invalid();
  const preset = Object.hasOwn(imagePresets[kind], value)
    ? imagePresets[kind][value]
    : null;
  const match =
    /^data:image\/(png|jpeg|webp|svg\+xml);base64,([A-Za-z0-9+/]+={0,2})$/.exec(
      preset ?? value,
    );
  if (!match) throw invalid();
  const bytes = Buffer.from(match[2], "base64");
  if (
    !bytes.length ||
    bytes.length > limit ||
    bytes.toString("base64") !== match[2]
  )
    throw invalid();
  // Only the bundled presets may contain SVG markup. The client rasterizes uploaded SVGs.
  let ext: Extension;
  if (preset) ext = "svg";
  else if (
    match[1] === "png" &&
    bytes.length >= 33 &&
    bytes.subarray(0, 16).toString("hex") === "89504e470d0a1a0a0000000d49484452"
  )
    ext = "png";
  else if (
    match[1] === "jpeg" &&
    bytes.length > 10 &&
    bytes.readUInt16BE(0) === 0xffd8 &&
    bytes[2] === 0xff &&
    bytes.readUInt16BE(bytes.length - 2) === 0xffd9
  )
    ext = "jpg";
  else if (
    match[1] === "webp" &&
    bytes.length > 20 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP" &&
    bytes.readUInt32LE(4) + 8 === bytes.length
  )
    ext = "webp";
  else throw invalid();
  return { bytes, ref: fileRef(kind, bytes, ext) };
}

export function prepareImages(input: ProjectImages) {
  const images: Partial<Record<ImageKind, Asset>> = {};
  for (const kind of kinds) {
    if (input[kind] !== undefined) images[kind] = prepare(kind, input[kind]);
  }
  return images;
}

async function assetsDirectory(root: string, create = false) {
  const path = join(dirname(root), "assets");
  if (create) {
    try {
      await mkdir(path);
    } catch (error) {
      if (errorCode(error) !== "EEXIST") throw error;
    }
  }
  await directory(path);
  if ((await realpath(path)) !== path)
    throw new Error("图片目录不能越过当前工作区。");
  return path;
}

async function readBytes(path: string, kind: ImageKind) {
  const limit = PROJECT_IMAGE_LIMITS[kind];
  const info = await lstat(path);
  if (!info.isFile() || info.nlink !== 1 || !info.size || info.size > limit)
    throw new Error("项目图片无效。");
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await file.stat();
    if (
      !stat.isFile() ||
      stat.nlink !== 1 ||
      stat.ino !== info.ino ||
      stat.dev !== info.dev
    )
      throw new Error("图片已更改。");
    const buffer = Buffer.alloc(info.size + 1);
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    if (bytesRead !== info.size) throw new Error("图片已更改。");
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

export async function readImage(root: string, kind: ImageKind, ref?: string) {
  const ext = extension(kind, ref);
  if (!ref || !ext) return null;
  try {
    await assetsDirectory(root);
    const bytes = await readBytes(join(dirname(root), ref), kind);
    return `data:${mimeTypes[ext]};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

// Publish both references in one metadata write. Unrelated or externally modified files
// are never overwritten, even when opening a folder shared with the original workshop.
export async function saveImages(
  root: string,
  current: ProjectImages,
  images: ReturnType<typeof prepareImages>,
  commit: (refs: ProjectImages) => Promise<void>,
) {
  await assetsDirectory(root, true);
  const refs = imagePaths(current);
  const created: string[] = [];
  try {
    for (const kind of kinds) {
      const asset = images[kind];
      if (!asset) continue;
      const path = join(dirname(root), asset.ref);
      try {
        const file = await open(path, "wx", 0o600);
        created.push(path);
        try {
          await file.writeFile(asset.bytes);
          await file.sync();
        } finally {
          await file.close();
        }
      } catch (error) {
        if (errorCode(error) !== "EEXIST") throw error;
        if (!(await readBytes(path, kind)).equals(asset.bytes))
          throw new Error(`${label(kind)}文件已被其他内容占用。`);
      }
      refs[kind] = asset.ref;
    }
    await commit(refs);
  } catch (error) {
    for (const path of created) await rm(path, { force: true }).catch(() => {});
    throw error;
  }
  for (const kind of kinds) {
    const old = current[kind];
    const ext = extension(kind, old);
    if (!old || !ext || refs[kind] === old) continue;
    try {
      await assetsDirectory(root);
      const path = join(dirname(root), old);
      if (fileRef(kind, await readBytes(path, kind), ext) === old)
        await rm(path);
    } catch {
      /* Leave missing or non-owned files alone. */
    }
  }
  return refs;
}
