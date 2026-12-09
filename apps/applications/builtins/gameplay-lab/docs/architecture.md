# 游戏沙盘代码结构

游戏沙盘按项目管理、编辑与试玩、玩法设计三层组织。棋盘经济与分支剧情共用方案格式，支持预设试玩、创建、编辑、保存和导出。

```text
main/
  app/
    App.tsx                  # 首页导航和项目入口
    projects/                # 创建、文件存取、版本及对局记录
    playground/              # 预设大厅和独立试玩页面
    workspaces/              # 剩余玩法的项目流程
  game-editor/
    GameEditor.tsx           # 棋盘与剧情的编辑入口
    GamePlayer.tsx           # 棋盘与剧情共用的试玩入口
    workbench/               # 三栏布局、画布和撤销重做
    fields/                  # 根据字段描述渲染可复用控件
    tools/                   # 地图、剧情关系图、卡片网格、回合规则
    scenes/                  # 棋盘、牌桌和剧情阅读界面
    extensions/              # 玩法模块的编辑组件和试玩面板
  game-design/
    registry.ts              # 玩法、空白创建方式和可玩预设登记
    document.ts              # 方案结构、版本和导出校验
    structures/              # JSON Schema 注册、引用与校验
    gameplays/               # 独立玩法模型、预设、校验与执行
    shared/                  # 卡牌、回合、装配等共享逻辑
```

## 依赖与运行

`app/` 装配项目和试玩入口。`game-editor/` 使用方案、状态和回调，`game-design/` 提供纯数据与执行逻辑。棋盘工作台从玩法定义读取地块类型、价格、租金和全局数值字段，数值编辑与规则校验使用同一组上下限。分支剧情的初始变量值、条件和后果复用整数输入控件。两种玩法共用三栏工作台、画布和撤销重做，剧情跳转使用关系图工具。

`game-design/registry.ts` 是预设的来源。同一预设可以在大厅直接开局，或深拷贝为自己项目的方案。「港湾地产」、「雾港来信」和「组合计分」分别存放在对应玩法的 `presets/` 中，均使用可导出的方案格式。

棋盘、剧情和组合计分项目从当前模型创建冻结的对局快照，由应用协调记录写入。大厅和导入文件的临时对局保存于页面内存。项目和临时会话共用试玩入口，各自按玩法加载棋盘、剧情或组合计分界面及相应执行器。回放使用冻结规则和命令，动画在保存成功后显示确定的掷骰、移动和收支。棋盘自动实验的纯计算在玩法目录的 `experiments/`，调度、续跑和文件操作在 `app/projects/board-economy/experiments/`。

## 项目方案和导出

```text
棋盘、剧情或组合计分项目/
  project.json               # 项目标识、方案标识、预设来源、策划备注和命名版本
  design.json                # 名称、玩法内容、数值与规则版本
  runs/                      # 项目试玩记录
  configs/playtest.json      # 组合计分场景与策略
  experiments/               # 棋盘和组合计分的实验记录
  exports/<时间与标识>/design.json
```

`design.json` 的 `format` 为 `gameplay-design`，包含 `schemaVersion`、`gameplayId`、`rulesVersion` 和 `model`。项目保存允许未达试玩门槛的草稿。导出要求方案通过与开局一致的就绪校验。正式开发可以读取棋盘地块与租金、剧情节点与条件，以及组合计分的卡牌数量、模块和得分规则。独立试玩页面用同一个方案解析器打开导出的文件。

棋盘经济、分支剧情和组合计分项目使用这套文件格式。斗地主和资源发展通过 `models/core.json` 读写项目模型。应用通过文件修改时间和快照检查外部写入，现有文件在发现格式冲突时可在项目库查看。

## 结构声明

`game-design/structures/` 支持按 `id` 和 `version` 登记 `dataSchema`、可选 `uiSchema` 和初始数据。结构校验使用 JSON Pointer 返回问题位置。棋盘工作台当前通过玩法定义的整数参数描述渲染输入框，`uiSchema` 可以作为独立的界面描述登记。

## 验证入口

```sh
pnpm --filter @mewvis/gameplay-lab check
pnpm --filter @mewvis/gameplay-lab test
pnpm --filter @mewvis/gameplay-lab test:projects
pnpm --filter @mewvis/gameplay-lab build
pnpm --filter @mewvis/gameplay-lab preview:packed
pnpm --filter @mewvis/gameplay-lab playground
```

打包预览使用隔离项目目录和生产 SDK。独立试玩入口使用内存状态，也可以用「打开方案文件」试玩导出的棋盘或剧情。
