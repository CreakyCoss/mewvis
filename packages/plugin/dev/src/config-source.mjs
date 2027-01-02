/** Parse metadata without running project code. The editor supplies its offline TS compiler. */
export const parseConfig = (ts, source) =>
  parseStatic(ts, source, "defineConfig", "@mewvis/plugin-dev");
export function parseDeclaration(ts, source, kind) {
  return parseStatic(
    ts,
    source,
    kind === "services" ? "defineServices" : "defineReferences",
    "@mewvis/plugin-sdk/" + kind,
  ).config;
}
function parseStatic(ts, source, factory, moduleName) {
  const file = ts.createSourceFile(
    "plugin.config.ts",
    source,
    ts.ScriptTarget.ESNext,
    true,
  );
  const assignment = file.statements.find(ts.isExportAssignment);
  const expression = assignment?.expression;
  if (
    file.parseDiagnostics.length ||
    !expression ||
    assignment.isExportEquals ||
    file.statements.some(
      (item) =>
        item !== assignment &&
        (!ts.isImportDeclaration(item) ||
          !ts.isStringLiteral(item.moduleSpecifier) ||
          item.moduleSpecifier.text !== moduleName),
    )
  )
    throw new Error("请使用静态配置，不能执行配置脚本。");
  const object =
    ts.isCallExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === factory &&
    expression.arguments.length === 1
      ? expression.arguments[0]
      : expression;
  if (factory !== "defineConfig" && !ts.isArrayLiteralExpression(object))
    throw new Error(factory + " 需要静态数组声明");
  if (factory === "defineConfig" && !ts.isObjectLiteralExpression(object))
    throw new Error("请使用 export default defineConfig({ … }) 声明插件配置。");
  const literal = (node) => {
    if (ts.isStringLiteralLike(node)) return node.text;
    if (ts.isNumericLiteral(node)) return Number(node.text);
    if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
    if (node.kind === ts.SyntaxKind.NullKeyword) return null;
    if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
    if (!ts.isObjectLiteralExpression(node))
      throw new Error("配置项只允许静态数据。");
    const result = {};
    for (const field of node.properties) {
      if (
        !ts.isPropertyAssignment(field) ||
        !(ts.isIdentifier(field.name) || ts.isStringLiteral(field.name))
      )
        throw new Error("请使用静态键值声明配置，不能使用表达式或展开语法。");
      const key = field.name.text;
      if (Object.hasOwn(result, key) || key === "__proto__")
        throw new Error("配置项无效或重复：" + key);
      result[key] = literal(field.initializer);
    }
    return result;
  };
  return { file, object, config: literal(object) };
}
