#!/usr/bin/env node
import { parseArgs } from "node:util";
import { resolve } from "node:path";
import { registry } from "../index.js";
import {
  loadKnowledgeConfiguration,
  knowledgeEnvironmentCredentials,
} from "./configuration.js";
import { startKnowledgeServer } from "./application.js";
import { seedKnowledgeDemo } from "./demo.js";

// Only advertise the shortcut when a single registered provider can use it.
const directoryProviders = registry.ids
  .map((id) => registry.get(id)!)
  .filter((provider) => provider.fromDataDirectory);
const directoryProvider =
  directoryProviders.length === 1 ? directoryProviders[0] : undefined;
const supportsDemo = registry.ids.some((id) => registry.get(id)?.supportsDemo);
const usage = [
  "Mewvis 知识库",
  "",
  "  pnpm start:knowledge --port 4317",
  "  pnpm start:knowledge --config /path/knowledge.json",
  ...(directoryProvider
    ? ["  pnpm start:knowledge --data /absolute/data/directory --headless"]
    : []),
  "",
  "  --config-dir <目录> 配置数据库目录，默认 ~/.mewvis/knowledge",
  "  --config <文件>    服务配置 JSON，相对目录按配置文件所在目录解析",
  ...(directoryProvider
    ? [
        `  --data <目录>      指定${directoryProvider.name}的数据目录，与 --config 二选一`,
      ]
    : []),
  "  --list-providers   列出已注册的知识库服务商",
  "  --host <地址>      默认 127.0.0.1",
  "  --port <端口>      默认 4317，0 自动分配",
  "  --client-origin <源> 允许指定来源通过 SDK 跨域访问 API，可重复指定",
  "  --frame-origin <源> 允许指定来源内嵌网页，可重复指定",
  "  --headless         只启动 API，不提供网页或系统目录弹窗",
  ...(supportsDemo
    ? ["  --demo             空知识库中创建示例资料，便于测试"]
    : []),
  "  --help             显示帮助",
  "",
  "认证令牌通过 KNOWLEDGE_API_TOKEN 环境变量提供，非本机监听必须配置。",
  "服务端 credentialRef 从同名环境变量解析。",
  "",
].join("\n");

function fromDirectory(directory: string) {
  if (!directoryProvider?.fromDataDirectory)
    throw new Error("无法确定使用数据目录的服务商，请使用 --config 指定服务。");
  return {
    provider: directoryProvider.id,
    config: directoryProvider.fromDataDirectory(resolve(directory)),
  };
}

export async function runKnowledgeCLI(staticDirectory?: string) {
  try {
    const { values } = parseArgs({
      options: {
        "config-dir": { type: "string" },
        data: { type: "string" },
        config: { type: "string" },
        "list-providers": { type: "boolean" },
        host: { type: "string" },
        port: { type: "string" },
        "client-origin": { type: "string", multiple: true },
        "frame-origin": { type: "string", multiple: true },
        headless: { type: "boolean" },
        demo: { type: "boolean" },
        help: { type: "boolean" },
      },
      strict: true,
    });
    if (values.help) {
      process.stdout.write(usage);
    } else if (values["list-providers"]) {
      process.stdout.write(registry.ids.join("\n") + "\n");
    } else {
      if (values.data !== undefined && values.config !== undefined)
        throw new Error("不能同时指定 --data 和 --config。");
      if (
        values.data === "" ||
        values.config === "" ||
        values["config-dir"] === ""
      )
        throw new Error("请指定有效路径。");
      const configuration = values.config
        ? await loadKnowledgeConfiguration(values.config)
        : values.data
          ? fromDirectory(values.data)
          : undefined;
      const port =
        values.port === undefined
          ? 4317
          : /^\d+$/.test(values.port)
            ? Number(values.port)
            : NaN;
      if (!Number.isSafeInteger(port) || port < 0 || port > 65535)
        throw new Error("端口必须为 0–65535 的整数。");
      const token = process.env.KNOWLEDGE_API_TOKEN;
      if (
        values.demo &&
        (!configuration || !registry.get(configuration.provider)?.supportsDemo)
      )
        throw new Error("当前服务商不支持写入示例资料。");
      const app = await startKnowledgeServer({
        ...(configuration ? { configuration } : {}),
        ...(values["config-dir"]
          ? { configDirectory: resolve(values["config-dir"]) }
          : {}),
        port,
        ...(values.host ? { host: values.host } : {}),
        ...(values["client-origin"]
          ? { clientOrigins: values["client-origin"] }
          : {}),
        ...(process.env.KNOWLEDGE_CLIENT_TOKEN
          ? { clientToken: process.env.KNOWLEDGE_CLIENT_TOKEN }
          : {}),
        ...(values["frame-origin"]
          ? { frameOrigins: values["frame-origin"] }
          : {}),
        ...(values.headless ? { directoryPicker: false } : {}),
        ...(!values.headless && staticDirectory ? { staticDirectory } : {}),
        ...(token ? { token } : {}),
        serviceOptions: {
          resolveCredential: knowledgeEnvironmentCredentials(process.env),
        },
      });
      try {
        if (values.demo && app.service) await seedKnowledgeDemo(app.service);
      } catch (error) {
        await app.close();
        throw error;
      }
      process.stdout.write(
        `知识库${values.headless ? "服务" : "应用"}已启动：${app.server.url}\nRPC：${app.server.rpcEndpoint}\n`,
      );
      let stopping = false;
      const stop = () => {
        if (stopping) return;
        stopping = true;
        void app
          .close()
          .catch(() => {
            process.exitCode = 1;
          })
          .finally(() => {
            if (process.connected) process.disconnect();
          });
      };
      if (process.send) {
        process.once("disconnect", stop);
        process.on("message", (message: unknown) => {
          if (message === "knowledge-close") stop();
        });
        if (process.connected)
          process.send({ type: "knowledge-ready", url: app.server.url });
        else stop();
      }
      process.once("SIGINT", stop);
      process.once("SIGTERM", stop);
    }
  } catch (error) {
    if (
      process.connected &&
      (error as NodeJS.ErrnoException)?.code === "EADDRINUSE"
    )
      process.send?.({ type: "knowledge-port-in-use" });
    process.stderr.write(
      `${error instanceof SyntaxError ? "配置文件不是有效的 JSON。" : error instanceof Error ? error.message : "知识库启动失败。"}\n`,
    );
    process.exitCode = 1;
    if (process.connected) process.disconnect();
  }
}
