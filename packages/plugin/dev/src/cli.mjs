#!/usr/bin/env node
import { PRODUCT_KEYS, PRODUCT_NAMESPACE } from "@mewvis/product-config";
import {
  createApplication,
  packApplication,
  validateApplication,
} from "./tooling.mjs";

import { startDev } from "./dev.mjs";
import { checkApplication } from "./check.mjs";

const parseArguments = (values) => {
  const positionals = [];
  const options = new Map();
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (value === "--") continue;
    if (!value.startsWith("--")) {
      positionals.push(value);
      continue;
    }
    const [key, inlineValue] = value.slice(2).split("=", 2);
    if (inlineValue !== undefined) {
      options.set(key, inlineValue);
      continue;
    }
    if (key === "local") {
      options.set(key, true);
      continue;
    }
    const next = values[index + 1];
    if (!next || next.startsWith("--"))
      throw new Error(`参数 --${key} 缺少值。`);
    options.set(key, next);
    index += 1;
  }
  return { positionals, options };
};

const usage = `用法
  ${PRODUCT_NAMESPACE}-plugin create <directory> [--name @scope/name] [--template data|chat|react|tools] [--local]
  ${PRODUCT_NAMESPACE}-plugin dev [directory] [--port 5173]
  ${PRODUCT_NAMESPACE}-plugin validate [directory]
  ${PRODUCT_NAMESPACE}-plugin check [directory]
  ${PRODUCT_NAMESPACE}-plugin build [directory] [--out-dir directory]
  ${PRODUCT_NAMESPACE}-plugin pack [directory] [--out-dir directory]`;

const main = async () => {
  const [command, ...values] = process.argv.slice(2);
  if (!command || command === "help" || command === "--help") {
    console.log(usage);
    return;
  }
  const { positionals, options } = parseArguments(values);
  if (command === "create") {
    const destination = positionals[0];
    if (!destination) throw new Error("plugin create 需要目标目录。");
    const result = await createApplication({
      destination,
      name: options.get("name"),
      template: options.get("template") ?? "data",
      local: options.has("local"),
    });
    console.log(`应用模板已创建：${result.name} -> ${result.root}`);
    return;
  }
  if (command === "validate") {
    const result = await validateApplication(positionals[0] ?? process.cwd());
    console.log(`插件校验通过：${result.manifest.name}`);
    return;
  }
  if (command === "dev") {
    await startDev(
      positionals[0] ?? process.cwd(),
      Number(options.get("port") ?? 5173),
    );
    return;
  }
  if (command === "check") {
    await checkApplication(positionals[0] ?? process.cwd());
    console.log("插件类型与运行边界检查通过");
    return;
  }
  if (command === "pack" || command === "build") {
    if (command === "build")
      await checkApplication(positionals[0] ?? process.cwd());
    await packApplication({
      source: positionals[0] ?? process.cwd(),
      target: options.get("target") ?? PRODUCT_KEYS.pluginManifest,
      outDir: options.get("out-dir"),
    });
    return;
  }
  throw new Error(`未知命令：${command}\n\n${usage}`);
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
