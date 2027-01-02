import { randomUUID } from "node:crypto";
import { mkdir, open, rename, unlink } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import lockfile from "proper-lockfile";

// The file may not exist on first use. Keep the lock beside the destination so
// separate host, CLI and agent processes serialize the entire read-modify-write.
export const withFileLock = async (path, run) => {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const release = await lockfile.lock(path, {
    realpath: false,
    retries: {
      retries: 40,
      factor: 1.25,
      minTimeout: 10,
      maxTimeout: 300,
      randomize: true,
    },
  });
  try {
    return await run();
  } finally {
    await release();
  }
};

export const writeFileAtomic = async (
  path,
  text,
  { mode = 0o600, dirMode = 0o700 } = {},
) => {
  const dir = dirname(path);
  await mkdir(dir, { recursive: true, mode: dirMode });
  const tmp = join(dir, `.${basename(path)}.${randomUUID()}.tmp`);
  const file = await open(tmp, "wx", mode);
  try {
    try {
      await file.writeFile(text, "utf8");
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(tmp, path);
  } catch (error) {
    await unlink(tmp).catch(() => {});
    throw error;
  }
};
