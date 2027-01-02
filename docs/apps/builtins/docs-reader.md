# 文档中心

`@mewvis/docs-reader` 是内置中文文档阅读应用，默认启用；用户保存的禁用状态优先。正常构建应用后，在应用列表打开「文档中心」。

打开后默认全屏，占满窗口工作区，宿主侧栏收起。顶部保留窗口拖动区域、全屏切换与返回应用列表的入口，不显示宿主应用详情栏。目录和正文各自在固定高度区域内滚动，始终保留滚动条轨道，内容超出时显示可拖动滑块。

## 阅读功能

- 按章节折叠的文档目录，支持父子页面。
- 标题、路径与正文全文搜索，展示命中摘要。
- Markdown 标题、列表、表格、引用、任务列表和代码块。
- 页内标题目录、面包屑、上一篇与下一篇。
- 页面内部链接与章节锚点跳转，当前 iframe 内支持前进／后退。
- 跟随宿主浅色／深色主题，小窗口可切换目录。
- 加载、无搜索结果、缺失页面及失败重试反馈。

阅读器随应用携带完整文档，断网可用，不读取工作区、不调用模型。浏览器历史和阅读位置只在当前应用 frame 存活期间保留；关闭后重新打开从首页开始。

## 工具与权限

- `mewvis_docs_catalog`：返回章节和文档元数据。
- `mewvis_docs_read`：按目录中的文档 ID 返回正文和页内目录。
- `mewvis_docs_search`：按标题、路径与正文搜索，最多返回 30 项。

仅声明 `open-external`，用于用户点击外部 HTTP(S) 链接。宿主工具只访问已打包的不可变文档索引，不接受文件路径读取请求。

## 构建与验证

在仓库根目录执行以下命令。

```sh
pnpm docs:build
pnpm docs:test
pnpm --filter @mewvis/docs-reader dev
```

[应用配置](../../../apps/plugins/builtins/docs-reader/plugin.config.ts)声明权限、图标、封面和工具入口。界面位于 `main/App.tsx` 与 `main/Sidebar.tsx`，样式维护在 `main/styles.css`。`plugin/tools.ts` 注册三个内部工具，只有宿主入口会打包文档索引。

`pnpm docs:build` 和 `pnpm --filter @mewvis/docs-reader build` 都会生成最新索引，并通过 `@mewvis/plugin-dev` 生成 `dist/mewvis/` 下的安装包。内置应用的整体构建同样会先生成索引，再按 `apps/plugins/registry.json` 登记顺序打包。

验证覆盖目录与链接、真实宿主加载和工具调用、无结果与非法文档 ID、打包后的离线读取以及 UI 资源。阅读器不执行 Markdown 原始 HTML；外部图片显示来源说明，Mermaid 作为代码展示。

运行 `pnpm docs:build` 后，已有的 1420 开发服务提供 [沙箱预览](http://127.0.0.1:1420/scripts/docs/preview.html)。预览复用正式 CSP 与浏览器桥，使用内存文档工具，支持切换主题、390 px 窄屏及模拟读取失败，不安装应用或调用真实模型。真实 Node 宿主通过上述端到端脚本单独验证。
