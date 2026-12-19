import { access, lstat, realpath } from "node:fs/promises";
import { constants } from "node:fs";
import { isAbsolute, join, parse, resolve } from "node:path";
import { fail } from "../../util.js";

export async function checkDirectory(input: unknown) {
  if (
    typeof input !== "string" ||
    !isAbsolute(input) ||
    resolve(input) === parse(input).root
  )
    fail("INVALID_ARGUMENT", "请明确指定已存在的专用数据目录。");
  const directory = resolve(input);
  try {
    if (!(await lstat(directory)).isDirectory()) throw Error();
    const root = await realpath(directory);
    await access(root, constants.R_OK | constants.W_OK);
    for (const file of [
      "knowledge.sqlite",
      "knowledge.sqlite-shm",
      "knowledge.sqlite-wal",
      "knowledge.sqlite-journal",
      "originals",
    ]) {
      const info = await lstat(join(root, file)).catch(
        (error: NodeJS.ErrnoException) => {
          if (error.code !== "ENOENT") throw error;
          return null;
        },
      );
      if (
        info &&
        (info.isSymbolicLink() ||
          (file === "originals"
            ? !info.isDirectory()
            : !info.isFile() || info.nlink !== 1))
      )
        throw Error();
    }
  } catch {
    fail(
      "INVALID_ARGUMENT",
      "请选择已存在且可读写的独立目录，不能使用符号链接。",
    );
  }
}
