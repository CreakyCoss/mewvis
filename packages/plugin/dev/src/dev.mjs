import {
  PRODUCT_CONFIG,
  APP_DISPLAY_NAME,
  PRODUCT_NAMESPACE,
  productId,
} from "@mewvis/product-config";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, searchForWorkspaceRoot } from "vite";
import ts from "typescript";
import react from "@vitejs/plugin-react";
import { validateApplication } from "./tooling.mjs";
import { createDevHost, toolMiddleware } from "./dev-host.mjs";
import { exists, isHostFile } from "./project.mjs";

// Match production esbuild's tsconfig aliases in the Vite preview, including inherited paths.
export function projectAliases(root) {
  const configPath = ts.findConfigFile(
    root,
    ts.sys.fileExists,
    "tsconfig.json",
  );
  if (!configPath) return [];
  const parsed = ts.getParsedCommandLineOfConfigFile(
    configPath,
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic(d) {
        throw new Error(ts.flattenDiagnosticMessageText(d.messageText, "\n"));
      },
    },
  );
  const options = parsed?.options ?? {};
  return Object.entries(options.paths ?? {}).map(([key, values]) => {
    const wildcard = key.endsWith("/*");
    if (!values.length || (key.includes("*") && !wildcard))
      throw new Error("开发预览仅支持精确路径别名和 /* 后缀别名");
    const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return {
      find: new RegExp(
        "^" +
          escape(wildcard ? key.slice(0, -1) : key) +
          (wildcard ? "(.+)$" : "$"),
      ),
      replacement: resolve(
        options.baseUrl ?? options.pathsBasePath ?? root,
        values[0],
      ).replace(/\*$/, "$1"),
    };
  });
}

export async function createDevServer(
  source,
  { port = 5173, middlewareMode = false } = {},
) {
  const { root, project, manifest } = await validateApplication(source);
  if (!project?.uiEntry)
    throw new Error(
      `React 开发预览需要 ${PRODUCT_CONFIG.files.pluginConfig} 和 UI 入口`,
    );
  const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const allowedPaths = [searchForWorkspaceRoot(root), packageRoot];
  // With --local the theme's font assets are outside the project. Expose
  // only the font files, never the linked repository or its dependency tree.
  if (manifest.dependencies?.["design-system"]) {
    const theme = createRequire(resolve(root, "package.json")).resolve(
      "design-system/theme.css",
    );
    const font = createRequire(theme).resolve("@fontsource-variable/inter");
    allowedPaths.push(resolve(dirname(font), "files"));
  }
  if (!(await exists(resolve(packageRoot, "dist/chat-ui.js"))))
    throw new Error(
      `应用开发运行时缺失；在 ${APP_DISPLAY_NAME} 仓库执行 pnpm --filter client build:chat-ui，或安装包含 dist 的工具包`,
    );
  const token = randomUUID();
  const runtime = createDevHost(project);
  const entry = `virtual:${PRODUCT_NAMESPACE}-app-entry`;
  const endpoint = `/__${PRODUCT_NAMESPACE}_application_tools__`;
  const descriptor = {
    name: manifest.name,
    version: manifest.version,
    ...project.config,
    endpoint,
    token,
  };
  const application = {
    name: productId("-plugin-dev"),
    enforce: "pre",
    resolveId(id) {
      if (id === entry) return "\0" + id;
    },
    load(id) {
      if (id === "\0" + entry)
        return `import { mountPreview } from ${JSON.stringify(resolve(packageRoot, "src/preview.js"))};
import App from ${JSON.stringify(project.uiEntry)};
const dispose = await mountPreview(App, ${JSON.stringify(descriptor)});
if (import.meta.hot) import.meta.hot.dispose(dispose);`;
    },
    transform(_code, id) {
      const path = id.split("?")[0];
      if (isHostFile(root, project, path))
        throw new Error(
          "React 页面不能导入 host 实现，请通过 SDK 调用宿主工具",
        );
    },
    async handleHotUpdate(context) {
      if (context.file.endsWith(PRODUCT_CONFIG.files.pluginConfig)) {
        context.server.config.logger.warn(
          "应用配置已修改，请手动重新运行 pnpm dev",
        );
        return;
      }
      if (isHostFile(root, project, context.file)) {
        await runtime.reload();
        // Refresh the preview when tool schemas or skill definitions change.
        context.server.ws.send({ type: "full-reload" });
        return [];
      }
      if (
        context.file.startsWith(resolve(root, "main") + "/") &&
        /\.(?:[cm]?[jt]s|json)$/.test(context.file)
      )
        await runtime.reload();
    },
    configureServer(server) {
      server.middlewares.use(endpoint, toolMiddleware(runtime, token));
      server.httpServer?.once("close", () => {
        void runtime.dispose();
      });
      return () =>
        server.middlewares.use(async (req, res, next) => {
          if (req.url !== "/" && req.url !== "/index.html") return next();
          try {
            const html = await server.transformIndexHtml(
              "/",
              `<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${APP_DISPLAY_NAME} Application Preview</title></head><body><script type="module" src="/@id/${entry}"></script></body></html>`,
            );
            res.setHeader("Content-Type", "text/html");
            res.end(html);
          } catch (error) {
            next(error);
          }
        });
    },
  };
  const server = await createServer({
    configFile: false,
    root,
    publicDir: false,
    plugins: [application, react()],
    resolve: {
      alias: projectAliases(root),
      dedupe: ["react", "react-dom", "@mewvis/plugin-sdk"],
    },
    optimizeDeps: {
      exclude: ["@mewvis/plugin-dev", "@mewvis/plugin-sdk/chat/react"],
      ...(middlewareMode ? { noDiscovery: true, include: [] } : {}),
    },
    server: {
      host: "127.0.0.1",
      port,
      strictPort: true,
      middlewareMode,
      ...(middlewareMode ? { hmr: false, watch: null } : {}),
      fs: { allow: allowedPaths },
    },
  });
  const close = server.close.bind(server);
  server.close = async () => {
    await runtime.dispose();
    await close();
  };
  return server;
}

export async function startDev(source, port = 5173) {
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("开发端口必须是 1–65535 的整数");
  const server = await createDevServer(source, { port });
  try {
    await server.listen();
    server.printUrls();
  } catch (error) {
    await server.close();
    throw error;
  }
  return server;
}
