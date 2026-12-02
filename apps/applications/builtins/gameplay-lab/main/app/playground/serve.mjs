import { context } from "esbuild";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const directory = await mkdtemp(join(tmpdir(), "gameplay-playground-"));
const entry = fileURLToPath(new URL("./main.tsx", import.meta.url));
let build;

async function close() {
  await build?.dispose();
  await rm(directory, { recursive: true, force: true });
}

try {
  await copyFile(
    new URL("./index.html", import.meta.url),
    join(directory, "index.html"),
  );
  build = await context({
    entryPoints: [entry],
    outdir: join(directory, "assets"),
    bundle: true,
    format: "esm",
    jsx: "automatic",
    target: "es2022",
    logLevel: "info",
  });
  await build.rebuild();
  await build.watch();
  const { port } = await build.serve({
    servedir: directory,
    host: "127.0.0.1",
    port: 5194,
  });
  console.log(`玩法试玩 · http://127.0.0.1:${port}/`);
} catch (error) {
  await close();
  throw error;
}
process.once("SIGINT", close);
process.once("SIGTERM", close);
