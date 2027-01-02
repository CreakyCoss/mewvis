# Mewvis 视觉系统

## 设计方向

Mewvis 的宿主工作台承载应用、聊天和管理界面。界面采用“冷白画布 + 清晰墨色 + 活力靛蓝”的现代工作台视觉语言：

- 内容优先，装饰退后；页面只保留一个明确的主操作。
- 冷白背景降低视觉噪音，纯白卡片只用于需要分组或抬升的内容。
- 主色用于主操作、选中态与焦点；状态通过 success、warning、error、info 区分，次级操作使用中性色。
- 图标统一使用 Lucide 线性图标，不使用 emoji 作为结构图标。
- 阴影只表达层级：页面卡片、浮层两级，不能在单页中随机定义多套阴影。

## 核心令牌

所有系统界面颜色以 `packages/design-system/tokens.css` 的浅色、深色语义变量为准；`theme.css` 提供 Tailwind 映射和共享样式。宿主与内置应用共同使用这套变量，组件中不新增固定色值或 `text-green-*` 等调色板类。

`theme.css` 是 `components.json` 指定的 shadcn 样式入口，也是项目维护的源码，常规构建不会重新生成它。新增语义色时在此补充 `@theme inline` 映射；日常换肤只修改 `tokens.css`。执行 shadcn 初始化、应用预设或安装带有样式的 registry 项时，需检查 CLI 对入口的改动，避免重新引入重复的颜色定义。

当前 `success` 使用低饱和、偏冷的青绿色，与靛紫主色搭配；成功状态仍通过勾选图标或文字表达。

| 角色                      | 用途                         |
| ------------------------- | ---------------------------- |
| `background`              | 页面画布                     |
| `surface`                 | 次级分区、工具栏背景         |
| `surface-raised` / `card` | 卡片、输入框、浮起内容       |
| `foreground`              | 主文字                       |
| `muted-foreground`        | 描述、辅助信息               |
| `primary`                 | 唯一主操作、选中态、焦点     |
| `success`                 | 完成、通过、正确反馈         |
| `warning`                 | 风险、等待确认、需注意       |
| `error` / `destructive`   | 错误与破坏性操作（同一色值） |
| `info`                    | 信息提示、重命名等中性变更   |
| `secondary` / `muted`     | 中性的次级操作、弱化背景     |
| `chart-1` … `chart-5`     | 图表系列、无状态含义的分类   |
| `accent`                  | 低强调选中态、图标底色       |
| `brand-pop`               | 品牌提示、微量活力强调       |
| `border` / `input`        | 分隔和输入边界               |

`primary/success/warning/error/info` 均提供 `-foreground`（实色背景上的文字）、`-subtle`（弱背景）和 `-border`（边框）。例如主要按钮用 `bg-primary text-primary-foreground`，“内置”标签用 `<Badge variant="primary">`，成功反馈用 `<Badge variant="success">`。`Badge` 和 `Alert` 均提供语义状态变体；共享 `Toaster` 也使用这些变量。

浅色与暗色必须同时使用语义变量，不在内容组件里写 `bg-white`、`bg-black/*` 或页面私有灰色；浮层遮罩使用 `bg-overlay/45`。分类颜色不借用成功或警告语义，改用 `chart-*`。

应用 iframe 由宿主注入 `tokens.css` 作为默认值，并在 `host:init`、`host:theme` 中传递宿主已解析的 `themeTokens`，自动应用到 iframe 根节点。宿主根节点的 `class`、`style`、`data-theme` 变化都会同步，因此仅修改主色也能更新已打开的应用，无需应用各自维护深浅两套颜色。原有 `mewvis:theme` 事件仍以浅色/深色字符串为 detail。普通 CSS 应用直接使用 `var(--primary)` 等变量；应用内不要覆盖共享语义变量为固定颜色。

共享视觉系统覆盖应用浏览、聊天任务与文件状态、共享浮层与提示、故事通用场景、文档中心、RSS、学习工坊和调试台。森林、赛博、武侠等明确的场景主题，以及办公室和学习首页插画保留独立艺术配色。

## 使用外观变量

普通 CSS 只需加载 `design-system/tokens.css`。它保持为可直接内联的单文件，宿主从中提取公共变量名，应用工坊也会直接读入这份文件。使用 Tailwind 的项目加载 `design-system/theme.css`，其中已包含公共变量。插画、游戏和画布的专用色保留在各自的组件里。

| 用途             | CSS 变量                                                            | Tailwind 用法                                                 | 默认尺寸                  |
| ---------------- | ------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------- |
| 内容标题         | `--text-title-size`、`--text-title-leading`                         | `text-title font-semibold`                                    | 22 / 30 px                |
| 正文             | `--text-body-size`、`--text-body-leading`                           | `text-body`                                                   | 15 px，行高 1.5 倍        |
| 控件和标签       | `--text-label-size`、`--text-label-leading`                         | `text-label font-medium`                                      | 14 / 20 px                |
| 辅助说明         | `--text-caption-size`、`--text-caption-leading`                     | `text-caption`                                                | 12 / 18 px                |
| 图标             | `--icon-size-sm`、`--icon-size`、`--icon-size-lg`、`--icon-size-xl` | `size-icon-sm`、`size-icon`、`size-icon-lg`、`size-icon-xl`   | 14 / 16 / 20 / 24 px      |
| 常规控件         | `--control-height`                                                  | `h-control`、`min-h-control`                                  | 36 px                     |
| 分组和内边距     | `--space-group`、`--space-inset`                                    | `gap-group`、`p-inset`                                        | 16 / 20 px                |
| 标签、控件、面板 | `--radius-tag`、`--radius-control`、`--radius-panel`                | `rounded-tag`、`rounded-control`、`rounded-panel`             | 5 / 8 / 14 px             |
| 主操作状态       | `--primary`、`--primary-hover`、`--primary-pressed`                 | `bg-primary hover:bg-primary-hover active:bg-primary-pressed` | 按主色派生                |
| 键盘焦点         | `--ring`、`--focus-ring-width`、`--focus-ring-offset`               | `app-control-focus`                                           | 2 px 实线，外偏移 3 px    |
| 触摸目标         | `--touch-target`                                                    | `app-touch-target`                                            | 粗指针设备至少 44 × 44 px |

新增语义类时，同步检查 `lib/utils.ts` 的合并规则。`cn("text-label text-primary")` 应保留字号和颜色，`cn("h-control h-8")` 应以调用方的明确尺寸为准。

### 预设、模式与局部试调

`design-system/contracts/appearance` 定义外观配置、六套预设和校验规则。服务端直接使用这个纯 JavaScript 入口，无需加载 React 或样式表。前端继续从 `design-system/lib/appearance` 导入相同的配置和生成主题变量的函数。

外观配置由 `version: 1`、`preset`、`scheme` 和可选的 `overrides` 组成。切换预设保留明暗模式。模式可设为 `system`、`light` 或 `dark`。选用 `system` 时，调用方把当前系统模式作为第二个参数传给 `resolveAppearance`，省略时以浅色解析。

| 可调项                                   | 支持的值                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------ |
| `preset`                                 | `default` 默认、`ocean` 海蓝、`pine` 松青、`clay` 陶土、`rose` 蔷薇、`graphite` 石墨 |
| `overrides.base`                         | `cool` 冷灰、`neutral` 中性、`warm` 暖灰                                             |
| `overrides.light`、`overrides.dark`      | 两个独立的 `#RRGGBB` 主色                                                            |
| `overrides.bodySize`、`overrides.radius` | 正文 14–18，基准圆角 0–16，均为整数                                                  |
| `overrides.density`                      | `compact`、`standard`、`relaxed`                                                     |

`normalizeAppearance(unknown)` 校验外部输入，忽略非法字段和与预设相同的覆盖项。未知版本或预设回到默认配置。只需保存规范化后的输入。`resolveAppearance` 返回的 `values` 保留用户选择的原色，`tokens` 给出实际应用的覆盖值。主色和选中文字分别以相应背景校验 4.5∶1 的对比度，必要时分别修正。切换方案时应清除旧的覆盖项，防止残留。

在同一页面对照主题时，让每个样例拥有独立的 `AppearanceScope`。容器会在本地重新解析变量，避免焦点环、选中背景和侧栏色仍沿用父级主题。内部的 Select、DropdownMenu 和 Dialog 默认将浮层挂在此容器中，调用方显式传入的 `container` 优先。未使用容器时保留 Radix 的默认挂载位置。

```tsx
import { AppearanceScope } from "design-system/components/appearance-scope";
import { Button } from "design-system/components/ui/button";
import {
  defaultAppearance,
  resolveAppearance,
} from "design-system/lib/appearance";

const appearance = resolveAppearance({
  ...defaultAppearance,
  preset: "ocean",
  scheme: "dark",
  overrides: { density: "relaxed" },
});

<AppearanceScope appearance={appearance} className="rounded-panel p-inset">
  <Button>保存笔记</Button>
</AppearanceScope>;
```

常规界面直接使用宿主主题。只有需要试调或对照时才引入局部容器。`design-system/preview` 是按需加载的本地示例，`useNotebookPreview()` 的同一份数据可供多个 `NotebookPreview` 和 `ControlPreview` 使用。它们不会调用模型、访问知识库或保存系统外观。

### 设置与全局保存

在「设置 → 外观」选择预设，按需调整浅色和深色主色、基础色、字号、圆角和密度。用「实时预览」试用表单、对话和知识库。窄窗口把「样式设置」和「实时预览」分成两个页签，切换页签会保留示例内容。

| 操作 | 对工作台的影响 |
| --- | --- |
| 切换模式、预设或调整参数 | 只更新预览。颜色格式有误时会提示，修正后才能应用 |
| 恢复默认 | 将草稿设为默认预设和跟随系统，确认应用后才生效 |
| 取消或刷新 | 放弃未应用的修改 |
| 应用样式 | 保存本机偏好并同步工作台和使用主题变量的应用。保存失败时保留草稿和原有主题 |

已应用的外观保存在当前数据目录的 `config.db`，默认路径为 `~/.mewvis/config.db`。桌面与 Web 切换使用同一数据目录时，共用同一份外观。不同数据目录各自保存。配置库只记录预设、明暗模式和相对预设的调整项。派生变量、任意 CSS、草稿与示例内容都不会写入。

- 启动页从 `localStorage` 的 `appStorageKey("appearance:v1")` 读取缓存，工作台在配置库就绪后以[外观接口](../runtime/server-settings.md#外观偏好)的结果为准。清除站点数据只会清掉缓存，下次启动时会从配置库恢复。
- 旧版客户端在该键下保存原始配置，更早的版本只保存 `theme` 的明暗值。首次读取时，只有配置库中还没有外观记录才会导入旧值。新缓存带有 `settings` 和 `updatedAt`，不会导入其他数据目录。
- 点击「应用样式」后，工作台等待配置库写入成功再更新全局样式和缓存。缓存写入失败不影响本次保存。读取配置库失败时，界面保留当前样式，可在外观页点「重新读取」。

`apps/client/src/workbench/appearance/` 管理系统明暗监听、窗口同步与根节点覆盖值。连接到同一后端的窗口通过 `appearance_settings_changed` 事件更新，重连后重新读取配置。如果本页仍有不同的草稿，可选择「载入新样式」或继续应用当前修改。普通应用接收公共主题变量。内置设计系统还可[读取已应用的外观](../apps/ui.md#内置设计系统的只读外观)，用于在应用内切换预览模式。外观页和设计系统各自保留试调参数、预览场景和示例内容。

## 组件、页面范例与业务边界

组件按用途分类。参考 [Ant Design 组件总览](https://ant.design/components/overview-cn/) 的功能分组，目录分为通用、布局与页面结构、导航与命令、输入与选择、表单、表格与列表、内容展示、反馈、浮层与菜单和 AI Elements。一个模块只登记在一类。全局搜索支持组件和子组件名称、导入路径、任务词、使用场景及原分类名。

组合是实现手段。可以直接导入、独立完成一项交互的控件都列在「组件」。参考 shadcn/ui 的 [Components](https://ui.shadcn.com/docs/components)、[Blocks](https://ui.shadcn.com/blocks) 和 [Data Table 指南](https://ui.shadcn.com/docs/components/base/data-table)，多个控件协作完成的任务放在「页面范例」，并附带可复制的 TSX。应用可以从范例开始删改，也可以只选用需要的部件。

| 位置 | 用途 | 示例 |
| --- | --- | --- |
| `design-system/components/ui/` | 语义、外观、键盘和焦点等基础交互 | `Button`、`Table`、`Item`、`Empty`、`Dialog`、`AlertDialog` |
| `design-system/components/` | 独立使用的通用控件 | `SearchInput`、`SegmentedControl`、`SettingsRow`、`FormDialog`、`ConfirmDialog` |
| `design-system/components/layout/` | 排列、容器、留白和滚动 | `Flex`、`Stack`、`Grid`、`Container`、`Pane`、`Page`、`SplitView` |
| `design-system/components/ai-elements/` | 可独立使用的 AI 交互 | `ModelSelector`、`PromptInput`、`Message`、`Tool`、`Sources` |
| `design-system/components/collection/` | 结构化展示和操作一组数据 | `CollectionToolbar`、`DataTable`、`DataList`、`Tree`、`VirtualList` |
| `design-system/hooks/` | 可以脱离外观使用的交互状态 | `useForm`、`useSelection` |
| `design-system/catalog` | 组件说明、搜索与 TSX 示例，支持程序读取 | `findSample`、`filterSamples`、`getComponentCatalog` |
| 设计系统应用的 `main/patterns/` | 可运行的页面示例和精简用法 | 管理列表、卡片浏览、分组设置、主从编辑和五个进阶范例 |

公共模块只依赖通用类型、内容插槽和回调。主题变量定义在 `tokens.css`。数据请求、权限、字段校验和具体业务动作归调用方。需要接入现有会话时，页面从 SDK 取得数据并绑定操作。宿主与子应用可以只复用部分控件，或保留自己的界面。

同一控件的外观、尺寸和临时状态用属性表达。若两种用法的交互职责或后续演化方向不同，保留独立接口。例如 `SettingsRow` 负责设置项的标题、说明与控件排布，`Field` 还要支持表单分组、校验和错误反馈。

- 使用 `<Button loading={saving}>保存</Button>` 保留原文，或加 `loadingText="保存中"` 指定临时文案。加载时按钮禁用并设置 `aria-busy`，结束后仍遵守调用方的 `disabled`。纯图标按钮用 `aria-label` 命名。加载属性用于原生按钮，`asChild` 由子元素自行处理交互。请求、错误提示和重试由页面管理。
- 少量互斥选项使用 `SegmentedControl`。工具栏和预览面板可以指定 `size="sm"`。两种尺寸都使用原生单选框，方向键切换选项，空间不足时自动换行。
- 从 `design-system/components/ui/empty` 导入 `Empty`。快捷用法传入 `title`、`description`、`icon` 和 `action`，默认用 `status` 播报标题和说明。需要立即告知失败时用 `role="alert"`，操作按钮留在播报区域外。自定义布局时，将 `EmptyHeader`、`EmptyMedia`、`EmptyTitle`、`EmptyDescription` 和 `EmptyContent` 作为子组件按需组合。空白原因和恢复动作由页面提供。
- 静态表格和列表优先用 `Table`、`Item`。需要排序和勾选时，由页面先筛选、排序和分页，再向 `DataTable` 传入行、稳定主键、列和排序回调。为数字列设置 `align="end"`。交互按钮和选择框各自拥有焦点。
- `Table` 和 `DataTable` 共用 `density` 的 `compact`、`default`、`comfortable` 三档。`TableFooter` 放合计，`TableCaption` 说明统计范围。`PaginationControls` 用从 1 开始的页码、每页条数和筛选结果总数生成按钮，页码变化时由调用方更新数据。有独立地址时用 `PaginationLink`。
- 在表格和列表的共同父级调用 `useSelection({ visibleKeys })`。若调用方管理选择，再传 `selectedKeys` 和 `onChange`。主键必须唯一且不随排序改变。全选只针对传入的键，跨页时把 `selectAllLabel` 改为「选择本页」。批量操作先说明作用范围，再使用 `selection.visible` 执行，筛选外的记录保留选择。
- `FormDialog` 固定标题和操作栏，字段区滚动。沙箱内使用按钮和键盘回调提交，校验错误由调用方定位。取消、关闭、遮罩和 Esc 都进入 `onRequestClose`。异步保存期间设置 `pending`，失败时保留草稿。危险操作通过 `ConfirmDialog` 说明对象、数量和后果，初始焦点放在取消按钮。

### AI Elements

参考 [shadcn/ui AI Elements](https://ui.shadcn.com/docs/ai-elements)，按组件子路径导入。对话、工具执行、任务、引用和开发结果都使用普通数据、子节点与回调。仅使用模型菜单无需 Chat 权限、会话、富文本编辑器或宿主注入。页面也可以直接复用[已有的 SDK 聊天入口](../apps/chat.md)。

| 用途 | 组件 |
| --- | --- |
| 对话与输入 | `Chat`、`Message`、`PromptInput`、`ModelSelector`、`Suggestion`、`Context` |
| 过程与确认 | `Reasoning`、`ChainOfThought`、`Tool`、`Confirmation`、`Checkpoint` |
| 任务与协作 | `Plan`、`Task`、`Queue`、`Subagent` |
| 引用与来源 | `InlineCitation`、`Sources` |
| 开发与产物 | `FileTree`、`Terminal`、`StackTrace`、`TestResults` |

`design-system/components/ai-elements/chat` 的 `Chat` 负责显示传入的消息和输入区。需要默认会话能力时用 `@mewvis/plugin-sdk/chat/react` 的 `Chat`。两个入口在同一文件使用时可以把前者命名为 `ChatView`。

下面的选择器放在 SDK 的 `Chat.Provider` 内。选项和选中值来自当前会话。配置更新沿用 SDK 的错误通道。

```tsx
import { useChatComposer } from "@mewvis/plugin-sdk/chat/react";
import { ModelSelector } from "design-system/components/ai-elements/model-selector";

function ComposerModel() {
  const { controls, disabled } = useChatComposer();
  return (
    <ModelSelector
      options={controls.resources.models ?? []}
      value={controls.options.selectedModelId}
      onValueChange={(selectedModelId) => controls.updateOptions({ selectedModelId })}
      disabled={disabled}
    />
  );
}
```

独立设置页可以把 `listModels()` 返回值映射为 `{ value: model.id, label: model.modelName, group: model.provider.name }`。选项失效不会静默切换到其他模型。推理强度等附加控制由页面组合。

- `PromptInput` 接收受控文本、提交和停止回调。Enter 提交，Shift + Enter 换行，中文输入法确认时保留草稿。提交是否成功、何时清空由调用方决定。富文本编辑器可使用同一文件导出的 `PromptInputFrame`。
- `ui/message-scroller` 负责滚动。直接子项使用稳定的 key，顶部插入旧记录时保留阅读位置。用户上翻后暂停跟随，回到底部后继续。
- `ui/trace` 在执行中或失败时默认展开。用户手动操作后尊重其选择。页面只传入允许展示的步骤摘要、输入和结果。工具授权、恢复、文件访问和执行均由业务侧负责。
- `ui/attachment`、`ui/code-block` 和 `ui/questionnaire` 可以独立用于文件、文本和单选追问。终端与代码块按纯文本显示，复制和打开文件通过传入操作实现。

### 组合布局

先分配可用空间，区域中的内容由页面选择。`Pane` 默认采用 `--space-inset` 水平内边距和 `--space-group` 垂直内边距。相邻区域用父级的 `gap` 控制距离。嵌套时只让一层负责同一侧的留白，画布或贴边列表可用 `inset={false}`。

| 区域排列 | 组合方式 |
| --- | --- |
| 上下 | 用纵向 `Stack` 排列两个 `Pane`。上区按内容定高，下区用 `flex-1` 占据剩余高度 |
| 顶部通栏 | 先上下排列，在下区放入横向分栏 |
| 右栏通高 | 先做横向分栏，在左栏内上下排列 |

固定分栏可使用 `Flex` 或网格。需要拖拽时用 `ui/resizable` 中的 `ResizablePanelGroup`、`ResizablePanel` 和 `ResizableHandle`。父容器提供可用高度。`Pane scroll` 让区域独立滚动。内部已有消息滚动或画布时，由内部组件管理视口。小屏可以按任务改为堆叠、抽屉或主从切换。

#### 基础布局

- `Stack` 默认纵向排列，横向时自动换行。`Flex` 与它共享实现，默认横排、无间距，适合一侧固定、另一侧占用剩余空间的场景。
- `Grid` 用 `minColumnWidth` 和 `columns` 控制最小列宽与列数上限。`stretch={false}` 会保留空列，筛选后只有一两项时卡片仍保持原宽。
- `Container` 支持 `readable`、`standard` 和 `full` 三档宽度。嵌套时用 `inset={false}` 取消内层边距。分割线 `Divider` 与 `Separator` 从 `ui/separator` 导出，使用同一实现。

#### 可选组合和区域内容

- 从 `layout/page-layout` 引入 `Page`，父容器提供高度。页头传 `<PageHeader variant="plain" … />`，按需提供 `aside` 和 `footer`。页头、正文和可选底栏默认共用水平边距。已有的 `PageLayout` 保留原先无边距的默认值。
- 页头下的 `Toolbar` 通过 `children` 和 `end` 并排放置分类、搜索等独立控件，控件保留自己的键盘行为。需要用方向键切换一组命令时传 `actions`，次要动作放在 `more` 菜单。
- 用 `Section` 表达内容分区。连续设置使用 `SettingsSection` 统一控件列宽，`SettingsRow` 的 `inline` 适合开关，`responsive` 让宽控件在空间不足时换行，`stacked` 让控件始终位于标题下方。
- `SettingsSection` 的 `controlWidth` 作用于直接子行里的 `responsive` 控件，`divided={false}` 可隐藏分隔线。页面负责设置项之间的依赖关系、保存时机和生效范围。
- `Page scroll="child"` 可嵌入 `SplitView`。`Master` 和 `Detail` 各自滚动，切换时保持挂载。普通分栏以 42rem 为界，`size="compact"` 适合短名称索引，以 32rem 为界。窄面板中由 `activePane` 控制显示区域，返回时焦点回到原条目。若详情里的表单自行滚动，将 `detailScroll` 设为 `"child"`。
- 从 `collection/selection-list` 引入 `DataList`，通过 `renderItem` 和 `actions` 分别渲染行内容与操作。需要勾选时再传 `selection` 与 `rowLabel`。原名称 `SelectionList` 仍然可用。

#### 页面范例

| 场景 | 布局组合 | 页面负责的选择 |
| --- | --- | --- |
| 管理列表 · 应用管理 | `Page`、`PageHeader`、`Toolbar`、`DataList` | 分类和搜索共用一行，启停与工具授权独立操作 |
| 卡片浏览 · 智能体 | `Page`、`PageHeader`、`Toolbar`、`Grid`、`Card` | 复用列表的筛选区，卡片根据可用宽度改变列数 |
| 分组设置 · 外观 | `Page`、`SettingsSection`、`SettingsRow` | 设置连续排列，出现草稿后再显示提交与取消 |
| 主从编辑 · 模型设置 | `Page`、`SplitView`、`Master`、`Detail` | 切换记录和离开页面时检查草稿，保留左侧浏览位置 |

以前由 `CollectionPage` 决定的表格与列表切换、批量操作及底栏逻辑，现由实验室的 `BatchCollection` 范例承担。原 `SettingsPage` 的标签页与统一保存行为移到 `TabbedSettings` 范例。新页面可直接从[设计系统应用](../apps/builtins/design-system-lab.md)复制相应的组合写法。应用授权、智能体和模型服务等业务流程留在各自页面。通用的会话订阅、草稿和操作沿用 SDK 公开接口。

#### 组织复杂交互

- 行和卡片使用 `ActionMenu`。单字段修改可以用 `InlineEdit`，保存失败时保留输入。多字段修改使用 `Form`，默认 Ctrl / ⌘ + Enter 提交，短表单可显式启用 `submitOnEnter`。
- 单个输入用 `FormField`，将回调中的 `id` 及无障碍属性传给实际控件。多个选项共同回答一个问题时用 `FieldSet` 和 `FieldLegend`。自定义排版可组合 `FieldLabel`、`FieldDescription` 和 `FieldError`。
- `design-system/hooks/use-form` 提供可选的 `useForm`。传入 `initialValues`、同步 `validate` 和保存动作 `onSubmit`，将返回的 `formProps` 展开到 `Form` 或 `FormDialog`。用 `setValue` 更新字段并显示 `errors`。提交失败可返回 `{ fieldErrors, error }`，草稿会保留，已标记的首个无效控件会获得焦点。成功后以提交的值为新基线，`reset()` 回到基线，`reset(record)` 切换记录。嵌套数据应不可变更新，可传 `isEqual` 自定义修改判定。页面也可以直接使用自己的状态管理。
- 数值用 `NumberInput`，区分空值和零。日期用 `DatePicker`，返回本地日期。固定时段用 `TimePicker`，值为 24 小时制 `HH:mm`。需要任意时刻时可用 `<Input type="time" />`。多项筛选用 `MultiSelect`，层级目录用 `Tree` 或 `TreeSelect`。大量等高内容可使用 `VirtualList`，行高包含分隔线。
- `FileUpload` 共用选择和拖放校验，只返回本地文件。上传、授权、服务端校验和持久化归调用方。`FilePreview` 原样显示前 64 KB 文本或预览常见位图，其他类型显示文件名和大小。
- 首次加载可用 `Skeleton`。只有需要暂时阻止操作的局部区域使用 `LoadingOverlay`。成功、空白与失败结果可复用 `Empty` 的标题、说明、图标和操作插槽。`ErrorBoundary` 隔离子组件的渲染异常，支持重试和 `resetKey` 恢复。

### 开发预览与检查

在应用列表打开内置[设计系统](../apps/builtins/design-system-lab.md)，可以查看实际计算的变量值、复制组件示例，或在「全部基础」用同一份笔记切换浅色和深色。应用和开发预览共用 `design-system/preview` 的试调控件及示例数据模型。

组件目录随 `design-system` 发布。应用、文档工具和设计 Agent 可以直接导入 `design-system/catalog`，无需启动实验室、挂载 React 或连接 SDK。

```ts
import { findSample, getComponentCatalog } from "design-system/catalog"

const catalog = getComponentCatalog()
const pageHeader = findSample("page-header")
```

`getComponentCatalog()` 返回可序列化的 `schemaVersion` 和 `components`。每项包含标识、分类、小节 `section`、中英文名称、导入路径、导出成员 `members`、关键词、用途摘要 `summary`、适用场景 `whenToUse`、选型边界 `avoidWhen` 和操作建议 `guidance`。带独立场景的条目还用 `responsibilities.component` 和 `responsibilities.caller` 区分组件和页面各自负责的行为。

`example` 仍指向默认用法。`examples` 包含全部场景的 `id`、`title`、`keywords` 和 `code`。`searchSamples("FieldSet")` 首先返回 `Field` 条目，`matchingExample(item, "FieldSet")` 可取到「字段分组」示例。旧名称 `findSample("model-picker")` 仍会返回 `ModelSelector` 条目。

新增模块时，在 `packages/design-system/catalog/entries.ts` 或 `ai-elements.ts` 登记名称和关键词，在 `descriptions.ts` 补齐说明。可操作场景在 `packages/design-system/preview/examples/` 下各写一个独立 TSX 模块，导出箭头函数 `Example`，通过 `illustrated` 登记场景。执行 `pnpm --filter design-system catalog:sync` 生成成员索引、示例文本和预览注册表。实验室从 `design-system/preview/examples` 加载编译后的场景，在样式入口引入 `design-system/preview/examples.css` 扫描示例用到的类。复制代码读取同一文件生成的文本。画廊缩略图留在应用的 `main/library/`。

页面范例在应用的 `main/patterns/catalog.ts` 登记，精简用法放在 `recipes.ts`。拆解视图根据当前可见的 `data-slot` 标出组件，直接读取共享目录里的说明。

运行 `pnpm --filter design-system test` 核对生成结果。`pnpm --filter @mewvis/design-system-lab test` 递归核对目录，检查重名、搜索和场景映射，并把每段用法作为独立 TSX 模块做类型检查。

在仓库根目录执行 `pnpm --filter client dev:appearance`，浏览器会打开 `/scripts/docs/appearance.html`。已有客户端开发服务时，可以直接打开此路径。预览提供明暗对照、新建笔记、知识库、对话和基础组件。可用“海蓝 + 宽松”检查 40 px 控件和海蓝焦点环，切换深色宿主后确认浅色预览仍保持浅色。

- `pnpm --filter design-system check` 和 `pnpm --filter design-system test` 检查类型、配置、颜色、密度和类名合并。
- `pnpm --filter client test:settings:appearance` 检查启动缓存与旧配置兼容性。用 `pnpm --filter client test:settings:appearance:browser` 启动隔离工作台，验证首次迁移、清除缓存、跨窗口同步、数据库锁冲突、读取重试以及外观页与设计系统的预览相互独立。
- `pnpm --filter client test:appearance:browser` 构建隔离的预览产物，检查实际颜色、键盘焦点、浮层、触摸和窄屏布局。
- `pnpm --filter client test:app-host:design-system:browser` 检查开发样式入口，并在宿主沙箱中验证内置应用的主题同步、试调、复制和场景交互。
- `pnpm --filter client test:app-host:theme` 和 `pnpm --filter client test:app-host:views:browser` 检查主题变量从宿主到应用及内嵌视图的同步。

浏览器测试默认使用本机 Playwright 的 Chromium。可用 `MEWVIS_PLAYWRIGHT_MODULE` 指定已安装的 Playwright 模块路径，用 `MEWVIS_VIEW_TEST_BROWSERS=chromium,webkit` 同时验证两种引擎。

## 排版

- 正文字号决定内容标题、标签和辅助说明的层级。正文每调整 1 px，其他层级随之调整，辅助说明最小为 12 px。保留根字号，避免整体缩放以 rem 定义的布局。
- 工作台页头固定为 18 / 24 px，字重 600。内容标题默认 22 / 30 px，字重 600。区块标题通常为 16–18 px。
- 正文字重 400，交互标签字重 500。辅助信息用于状态、时间和计数，关键操作说明用正文。
- 中文使用系统无衬线回退；沉浸式故事正文可使用 `font-serif`。

## 间距、圆角和层级

- 间距遵循 4px/8px 节奏，页面常用 16/24/32px。
- 紧凑、标准和宽松三档的常规控件高度依次为 32、36、40 px，分组间距为 12、16、20 px，面板内边距为 16、20、24 px。Button、Input、InputGroup、Select 和菜单项使用这些语义尺寸。保留显式的小号、大号和图标按钮规格。
- 开关保留轨道比例并扩大命中范围。关键触摸操作至少预留 44 × 44 px，周边留出间距防止命中区域重叠。
- 基准圆角默认为 10 px。标签、控件和面板分别取基准的 0.5、0.8 和 1.4 倍并四舍五入。原有通用圆角尺度继续可用。
- 页面抬升卡片使用 `.app-panel`，可点击卡片使用 `.app-interactive-card`。
- 空状态优先使用 `Empty`，说明为什么没有内容，并给出可执行的下一步。自行排版的页面可用 `.app-empty-state` 设置虚线边框和背景。

## 页面结构

页面优先采用以下层级：

1. 统一页面头部：图标、页面标题、单行说明、主要操作。
2. 可选的筛选/标签栏。
3. 限宽主内容区；长文保持可读行长。
4. 空状态或内容网格。

侧栏负责全局导航和最近内容，不应与页面主标题争夺视觉权重。

### 通用 PageHeader

应用浏览页独立排布搜索、创建与视图切换操作。智能体、插件、模型与沙箱设置等常规宿主页统一使用 `PageHeader` 的默认布局。标题、说明、图标、返回按钮、内边距和操作区间距均由组件管理，页面只传入内容、是否显示及业务回调，不再各自编写头部样式。

知识库工作台、技能页与中枢办公室各自管理页面布局和头部样式。

视觉实现位于 `packages/design-system/components/page-header.tsx`，宿主页直接从 `design-system/components/page-header` 导入。

| 参数                               | 用途                                                                   |
| ---------------------------------- | ---------------------------------------------------------------------- |
| `title` / `description`            | 标题、可选说明；不传的内容不占位                                       |
| `icon`                             | 可选图标；尺寸、底座、颜色、与标题间距由组件统一提供                   |
| `actions`                          | 可选右侧操作，传入 Button 或 Fragment；操作间距由组件管理              |
| `showBack` / `onBack`              | 是否显示返回及返回回调，按钮与箭头由组件统一渲染；传入 onBack 默认显示 |
| `backLabel` / `backDisabled`       | 返回按钮的可访问名称、禁用状态；缺少回调时禁用                         |
| `titleAction`                      | 标题旁的状态、计数或信息入口                                           |
| `toolbar`                          | 可选的页签、搜索或筛选工具区                                           |
| `variant`                          | `plain`、`bordered`、`soft` 仅改变底色和分隔线；不改变字号、尺寸或间距 |
| `titleAs`                          | 标题 h1/h2 语义，视觉规格相同                                          |
| `leading` / `content` / `children` | 自定义组件扩展入口；常规宿主页不使用这些入口绕过标准排版               |

```tsx
<PageHeader title="应用" description="为你的创作，选一件顺手的工具。" actions={<ApplicationActions />} />

<PageHeader title="智能体" description="从配置库添加，或新建自己的智能体" actions={<AgentActions />} />

<PageHeader
  title="模型设置"
  description="管理模型服务、凭据与可用模型"
  showBack
  backLabel="返回设置"
  onBack={() => navigate("/settings")}
  actions={<AddProviderButton />}
/>
```

统一调整入口位于 `packages/design-system/tokens.css`：标题 `--page-header-title-size`（18px）与 `--page-header-title-leading`（24px），说明 `--page-header-description-size`（13px），以及 `--page-header-description-gap`、`--page-header-gap`、`--page-header-inline-gap`、`--page-header-height`（标题行最小 88px）、`--page-header-padding-x`、`--page-header-padding-y`。使用此组件的常规页面没有独立的 density、titleSize、descriptionSize 或 padding 覆盖。

空间不足时按同一规则换行；是否有图标、返回、右侧操作不改变排版规格。右侧业务按钮使用 design-system Button 的默认字体和尺寸。

开发预览 `/scripts/docs/page-header.html` 提供可选内容、统一返回、自定义组件开关，以及统一字号调节，可以同时观察各示例同步变化。

## 弹窗与反馈状态

- 表单弹窗使用“抬升头部 + 画布内容 + 固定操作栏”三段结构；内容过高时只滚动中段，头部和主操作保持可见。
- 弹窗标题区可使用 40px 的强调图标底座，说明保持一到两行；关闭按钮位于右上角，异步提交期间可禁用关闭。
- 模态遮罩统一使用约 45% 的深色 scrim，并只用轻微背景模糊隔离层级；确认框、表单弹窗和侧滑面板不得各自定义不同强度。
- 下拉菜单和选择器使用面板圆角、浮层阴影和语义边框。菜单项与选择项的最小高度跟随控件密度。
- 表单字段必须有持续可见且与控件关联的标签；可选字段在标签旁标注，不依赖 placeholder 充当标签。
- 异步提交按钮同时禁用并展示加载图标，避免重复提交；长任务使用 `role="status"` 和 `aria-live="polite"`。
- 错误使用语义化 `Alert` 或 `role="alert"`，不能只依赖红色；提示应说明发生了什么，并在可行时给出恢复路径。
- 破坏性操作必须二次确认，并使用 `destructive` 语义样式；取消操作始终保持次要层级。
- 列表空状态必须说明为什么为空，并提供最直接的下一步；加载状态需要与空状态在文案和图标上明确区分。
- 页面内切换一级视图时重置内容滚动位置，避免新页面从旧页面的中段开始显示。
- 动态对象与数组表单必须形成清晰的分组表面，新增、删除和空状态都要有明确文字；标签与控件通过 `htmlFor`、`aria-label` 或 `aria-labelledby` 关联。
- 自定义页签遵循标准 tab 语义，支持左右方向键以及 Home/End 导航，当前页签之外的项不进入普通 Tab 顺序。

## 交互与无障碍

- 所有交互有 hover、pressed、focus-visible、disabled 状态。
- 焦点使用 `ring` 语义色。组合输入框由 `app-field-focus` 在外框显示焦点，输入元素可使用 `focus-visible:outline-none` 避免双层轮廓。
- 快速反馈使用 `--motion-fast`（120 ms），常规过渡使用 `--motion-base`（180 ms）。启用 `prefers-reduced-motion` 后取消过渡并缩短动画。
- 图标按钮必须提供 `aria-label`。
- 普通正文对比度至少 4.5:1；状态不能只通过颜色表达。

## 对话与执行过程

- 助手消息使用 `.app-message-surface` 形成完整但克制的阅读纸面；用户消息保持紧凑的 `primary` 气泡，两者不能混用同一背景层级。
- 思考与工具调用统一使用 `.app-process-block`、`.app-process-trigger`、`.app-process-content`；运行、完成、异常必须同时呈现图标或文字，不只依赖颜色。
- 已完成的长过程可以自动收起，但必须保留用户手动展开后的选择；折叠按钮提供 `aria-expanded` 和明确的状态说明。
- Markdown 正文保持 14px / 24px 的阅读节奏，超长链接和文本允许换行，代码与表格只在自身容器内横向滚动。
- 加载状态使用 `role="status"`，错误使用 `role="alert"` 并给出恢复方向；提问卡片的输入必须有持续可见标签。

## 沉浸式故事场景

- 酒馆可按题材保留独立背景、气氛色和消息材质，但按钮高度、焦点环、错误反馈、加载状态和键盘语义仍遵循全局设计系统。
- 角色、用户、旁白三类消息必须有稳定的布局方向和可访问名称；角色头像、消息正文与时间信息形成一个阅读单元。
- 流式生成仅在用户停留于末尾时自动跟随；用户向上阅读后不得强制回底，并提供明确的“回到最新”操作。
- 角色设定不能只依赖悬停查看，触发卡片必须可聚焦并支持点击或触控。
- 故事输入区明确提示发送、换行和文件引用方式；文件建议项拥有至少 40px 高度、hover 与 focus-visible 状态。
