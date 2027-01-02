import { execFileSync } from "node:child_process";
import {
  chmod,
  copyFile,
  readdir,
  readFile,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const platforms = {
  "darwin-arm64": "aarch64-apple-darwin",
  "darwin-x64": "x86_64-apple-darwin",
  "win-x64": "x86_64-pc-windows-msvc",
  "win-arm64": "aarch64-pc-windows-msvc",
  "linux-x64": "x86_64-unknown-linux-gnu",
  "linux-arm64": "aarch64-unknown-linux-gnu",
};

export const buildNative = async (modulesRoot) => {
  const host = `${process.platform === "win32" ? "win" : process.platform}-${process.arch}`;
  const platform = process.env.NODE_RUNTIME_TARGET ?? host;
  const target = platforms[platform];
  if (!target) throw new Error(`版本管理引擎不支持目标平台 ${platform}`);
  const windows = platform.startsWith("win-");
  const binary = windows ? "mewvis-git.exe" : "mewvis-git";
  const cwd = fileURLToPath(new URL("../main/engine/", import.meta.url));
  const output = join(cwd, "target");
  const runner = windows && process.platform !== "win32" ? ["xwin"] : [];
  execFileSync(
    "cargo",
    [
      ...runner,
      "build",
      "--release",
      "--locked",
      "--target",
      target,
      "--target-dir",
      output,
    ],
    {
      cwd,
      stdio: "inherit",
    },
  );
  const destination = join(modulesRoot, binary);
  await copyFile(join(output, target, "release", binary), destination);
  if (!windows) await chmod(destination, 0o755);
  await bundleNotices(cwd, target, modulesRoot);
};

// Keep notices tied to Cargo.lock and the actual target rather than a second hand-maintained list.
const bundleNotices = async (cwd, target, modulesRoot) => {
  const metadata = JSON.parse(
    execFileSync(
      "cargo",
      [
        "metadata",
        "--locked",
        "--offline",
        "--format-version",
        "1",
        "--filter-platform",
        target,
      ],
      { cwd, encoding: "utf8" },
    ),
  );
  const notices = [];
  for (const pkg of metadata.packages) {
    if (!pkg.source) continue;
    const root = dirname(pkg.manifest_path);
    const files = (await readdir(root, { withFileTypes: true }))
      .filter(
        (item) => item.isFile() && /^(LICENSE|COPYING|NOTICE)/.test(item.name),
      )
      .map((item) => item.name)
      .sort();
    if (pkg.name === "libgit2-sys")
      files.push("libgit2/COPYING", "libgit2/AUTHORS");
    notices.push(`# ${pkg.name} ${pkg.version}`);
    for (const file of files)
      notices.push(await readFile(join(root, file), "utf8"));
  }
  await writeFile(
    join(modulesRoot, "THIRD_PARTY_NOTICES.txt"),
    notices.join("\n\n"),
  );
};
