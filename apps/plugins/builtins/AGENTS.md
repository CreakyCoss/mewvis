# Mewvis 内置应用

修改内置应用前，先阅读 plugin-dev 的[应用开发规范](../../../packages/plugin/dev/authoring/AGENTS.md)，按任务查阅 [SDK 使用规范](../../../packages/plugin/dev/authoring/sdk.md)和 [UI 使用规范](../../../packages/plugin/dev/authoring/ui.md)。其中的工程路径相对当前应用包。

- 仓库内部依赖使用 `workspace:*`。新增或移除内置应用时同步检查 `apps/plugins/registry.json`。
- 从仓库根目录使用 `pnpm --filter <应用包名>` 运行该包提供的检查、测试和构建脚本。
- 应用目录下的 `AGENTS.md` 只补充本应用特有的业务约束。通用规则统一维护在 `packages/plugin/dev/authoring/`。
