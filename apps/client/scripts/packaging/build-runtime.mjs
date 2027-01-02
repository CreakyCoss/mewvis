import { execFileSync } from "node:child_process";

// Select one architecture up front for the runtime, plugin executables and server dependencies.
const target = process.argv[2];
if (!/^(win|darwin|linux)-(x64|arm64)$/.test(target)) throw new Error(`Unsupported runtime target: ${target}`);
execFileSync(process.execPath, [process.env.npm_execpath, "run", "build:agent-runtime"], {
  env: { ...process.env, NODE_RUNTIME_TARGET: target },
  stdio: "inherit",
});
