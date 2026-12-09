import { context } from "esbuild";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = await mkdtemp(join(tmpdir(), "mewvis-scene-editor-"));
let build;

async function close() {
  await build?.dispose();
  await rm(dir, { recursive: true, force: true });
}

try {
  await copyFile(
    new URL("./index.html", import.meta.url),
    join(dir, "index.html"),
  );
  build = await context({
    entryPoints: [fileURLToPath(new URL("./main.tsx", import.meta.url))],
    outdir: join(dir, "assets"),
    bundle: true,
    format: "esm",
    jsx: "automatic",
    target: "es2022",
  });
  await build.rebuild();
  await build.watch();
  const { port } = await build.serve({
    servedir: dir,
    host: "127.0.0.1",
    port: Number(process.env.SCENE_EDITOR_PORT ?? 5195),
  });
  console.log(`场景编辑器 · http://127.0.0.1:${port}/`);
} catch (error) {
  await close();
  throw error;
}

process.once("SIGINT", close);
process.once("SIGTERM", close);
