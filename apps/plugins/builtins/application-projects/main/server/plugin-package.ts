import { posix } from "node:path";
import { PRODUCT_KEYS } from "@mewvis/product-config";
import {
  hostSource,
  packageManifest,
} from "@mewvis/plugin-dev/project-contract";
import { parseDeclaration } from "@mewvis/plugin-dev/config-source";
import { validateServices } from "@mewvis/plugin-sdk/services";
import { validateReferences } from "@mewvis/plugin-sdk/references";
import ts from "./generated/compiler.js";
import sdk from "./generated/node-sdk.js";
import type { projectConfig } from "./config.js";
import type { FileMap } from "../contracts.js";

// Offline build. Transpile only the saved source graph, without importing project
// modules, running package scripts or reading the user's node_modules.
export function compilePlugin(
  files: FileMap,
  { config, manifest }: ReturnType<typeof projectConfig>,
) {
  const pkg = packageManifest(config, config.app ? "./ui.js" : undefined);
  if (pkg.ui) pkg.ui.style = "./ui.css";
  // Project cards use the project-owned images directly.
  delete pkg.icon;
  delete pkg.cover;
  const result: FileMap = Object.create(null);
  const source = (entry: string) => {
    if (!Object.hasOwn(files, entry))
      throw new Error("找不到宿主模块 " + entry);
    return files[entry];
  };
  if (config.services) {
    if (!config.permissions.includes("application-data"))
      throw new Error("只读存储服务需要声明 application-data");
    pkg.services = validateServices(
      parseDeclaration(ts, source(config.services.slice(2)), "services"),
    );
    if (config.references)
      pkg.references = validateReferences(
        parseDeclaration(ts, source(config.references.slice(2)), "references"),
        pkg.services,
      );
  }
  if (pkg.app) {
    result["sdk.js"] = sdk;
    const built = new Set<string>();
    const emit = (path: string, code: string) => {
      const out = path.replace(/\.[jt]s$/, ".js");
      if (built.has(path)) return out;
      built.add(path);
      if (Object.hasOwn(result, out))
        throw new Error("宿主模块输出冲突 " + out);
      result[out] = "";
      function dependency(spec: string) {
        if (spec.startsWith("node:")) return spec;
        let dest = "sdk.js";
        if (
          ![
            "@mewvis/plugin-sdk",
            "@mewvis/plugin-sdk/services",
            "@mewvis/plugin-sdk/references",
          ].includes(spec)
        ) {
          if (!spec.startsWith("./") && !spec.startsWith("../"))
            throw new Error("外部依赖请使用 plugin-dev 构建 " + spec);
          const base = posix.join(posix.dirname(path), spec);
          const file = [
            base,
            base.replace(/\.js$/, ".ts"),
            base + ".ts",
            base + ".js",
            base + "/index.ts",
            base + "/index.js",
          ].find((name) => Object.hasOwn(files, name));
          if (
            !file ||
            !/^(plugin|main\/server)\/.+\.[jt]s$/.test(file) ||
            file.endsWith(".d.ts")
          )
            throw new Error("找不到宿主模块或引用越界 " + spec);
          dest = emit(file, source(file));
        }
        return "./" + posix.relative(posix.dirname(out), dest);
      }
      const output = ts.transpileModule(code, {
        fileName: path,
        reportDiagnostics: true,
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
        },
        transformers: {
          after: [
            (context) => (file) => {
              const visit: import("typescript").Visitor = (node) => {
                if (
                  ts.isStringLiteral(node) &&
                  (ts.isImportDeclaration(node.parent) ||
                    ts.isExportDeclaration(node.parent)) &&
                  node.parent.moduleSpecifier === node
                )
                  return ts.factory.createStringLiteral(dependency(node.text));
                if (
                  ts.isCallExpression(node) &&
                  node.expression.kind === ts.SyntaxKind.ImportKeyword
                )
                  throw new Error("请使用静态 import 引入宿主模块");
                return ts.visitEachChild(node, visit, context);
              };
              return ts.visitEachChild(file, visit, context);
            },
          ],
        },
      });
      const error = output.diagnostics?.find(
        (d) => d.category === ts.DiagnosticCategory.Error,
      );
      if (error)
        throw new Error(
          path + " " + ts.flattenDiagnosticMessageText(error.messageText, "\n"),
        );
      result[out] = output.outputText;
      return out;
    };
    emit(
      "index.ts",
      hostSource(
        {
          hostEntry: config.entry,
          toolsEntry: config.tools,
          skillsEntry: config.skills,
        },
        manifest.name,
      ),
    );
  }
  result["package.json"] = JSON.stringify({
    name: manifest.name,
    version: manifest.version,
    description: manifest.description,
    type: "module",
    [PRODUCT_KEYS.pluginManifest]: pkg,
  });
  return result;
}
