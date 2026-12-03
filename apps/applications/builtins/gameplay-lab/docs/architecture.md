# 代码结构与框架边界

`app.config.ts` 指定 `main/app/App.tsx` 为游戏沙盘的宿主入口，首页可进入项目库和全部玩法。应用内的全部玩法与 `main/app/playground/main.tsx` 提供的独立开发页面共用 `Playground.tsx`。试玩大厅直接调用设计层，在页面内存中推进对局。设计层提供玩法、规则校验和可复用界面。

```text
main/
  app/
    App.tsx                # 项目管理入口、项目库和导航
    playground/            # 独立试玩入口与临时对局
    registry/              # 玩法登记、创建方式与工作区分派
    projects/              # 项目与版本、试玩记录和配置文件存取
    workspaces/
      board-economy/       # 棋盘项目与自动实验流程
      doudizhu/            # 斗地主项目与对局保存
      branching-story/     # 文字冒险项目与对局保存
      turn/                # 组合计分、资源发展的项目与实验流程
    ui/                    # 项目与工作区共用的表单、弹窗和试玩窗口
    styles/                # 应用全局样式和统一加载入口
  game-design/
    index.ts               # 五个玩法和结构声明的入口
    structures/            # JSON 结构注册、引用和校验
    gameplays/
      board-economy/       # 基础配置、执行、对局、实验计算及专属 UI
      doudizhu/            # 牌型、执行、自动玩家、组合及专属 UI
      card-scoring/        # 计分、示例、组合模块、编辑器和牌桌
      resource-development/ # 回合经营规则与示例
      branching-story/     # 叙事模型、执行、路径分析和专属 UI
      turn-simulators.ts    # 组合计分与资源发展的模拟器登记
    shared/
      cards/               # 卡牌模型、牌区和选择原语
      turns/               # 回合模型、执行、策略、实验和记录
      composition/         # 组合校验、运行装配及共享模块
      ui/                  # 共用编辑组件和界面装配
```

## 修改约定

- `app/` 调用 `game-design/`。工作区协调保存、切换页面和试玩；编辑及试玩组件通过数据和回调与宿主交互。
- 每个玩法通过自己的 `index.ts` 提供定义、配置与执行入口，专属界面由同目录的 `ui/index.ts` 提供。共享组件放在 `game-design/shared/ui/`。
- 棋盘、剧情和牌库编辑器通过 `game-design/shared/ui/editor/` 共用三栏工作台和撤销重做。棋盘和剧情启用画布操作，牌库使用卡片网格与筛选。各玩法组件编辑自己的模型。
- 玩法规则、结构校验、记录重算和实验计算可直接调用。文件存取由 `app/projects/` 处理，`app/workspaces/` 管理会话与实验进度。
- 游戏场景与自动玩家均调用相同的确定性执行器。组合计分的 `ui/play/preview.ts` 负责得分预估，最终结算、成本与越界检查由执行器完成。
- 数值试玩会话在 `app/workspaces/turn/records/use-run-session.ts` 管理。每次操作保存成功后更新可见状态；关闭游戏窗口保留记录。
- `app/styles/index.css` 按原有顺序加载应用及玩法样式。游戏场景的样式放在对应的组件目录。

斗地主拥有独立的 `DoudizhuModel / DoudizhuState / DoudizhuCommand / DoudizhuView`，实现 `GameRuntime`。组合计分通过通用装配器接入数值核心，配对奖励按注册模块贡献有效规则，界面通过数值适配器装配；资源发展继续使用已有数值能力。条件叙事使用既有独立模型、执行与阅读工作区。

`GameRuntime` 约定创建、校验、推进、玩家视图、合法候选和自动决策，不要求不同框架共享状态字段。数值验证、策略参数扫描仍只服务数值框架，斗地主当前提供人工试玩、基础自动对手及历史回放。

斗地主通过 `composition` 引用骨架、布局及模块版本，具体配置保存在 `extensions`。通用装配器根据注册模块接入初始化、合法命令、结算、私有视图和自动决策；界面装配器加入对应编辑页和牌桌区域。斗地主核心、工作区和基础牌桌不直接引用英雄实现。经典预设与自定义方案走同一流程，完整约定见[玩法组合与模块接入](composition.md)。目前不提供跨框架任意装配机制。

叙事和斗地主的文件记录共用 `app/projects/record-store.ts`，框架提供自己的解析与重算函数；公共仓库负责目录身份、独占创建、外部修改检查及不兼容文件的确认删除。组合计分的专属导航、编辑和牌桌由 `app/workspaces/turn/card-scoring-ui.tsx` 提供，`NumericWorkspace` 不再直接引用这些组件。

## 项目磁盘结构

用户仍手动创建项目并选择父目录。框架实现由应用内置，示例内容为可选来源；用户修改自己的 JSON。

```text
项目目录/
  models/core.json        # 内容、可调整规则及项目元数据、命名版本
  configs/playtest.json   # 数值玩法的场景与自动玩家
  runs/                   # 冻结模型、决策、事件与结果
  experiments/            # 实验方案与样本
  backups/                # 应用/重置示例前的副本，按需创建
  .mewvis/workspace.json  # 宿主目录登记
  workspace.db            # 宿主工作区数据库
```

项目元数据中的 `direction` 保存玩法框架标识，模拟器引用保存执行版本。目录项目、数值对局和实验分别接受 v4、v3 和 v4 格式，斗地主模型及对局分别使用 `gameplay-doudizhu-v1` 和 `gameplay-doudizhu-run-v1`。组合玩法的项目和对局均要求显式组合声明。

## 结构声明

`main/game-design/structures/index.ts` 提供独立注册表，由 `main/game-design/index.ts` 导出。复用结构和自定义结构使用相同的 `StructureDeclaration`，包含 `id`、`version`、`dataSchema`，可附带编辑描述 `uiSchema` 和初始数据 `defaults`。

```ts
const estate = { id: "estate", version: 1 };
const registry = createStructureRegistry([
  {
    ...estate,
    dataSchema: {
      type: "object",
      properties: { rent: { title: "租金", type: "integer", minimum: 1 } },
      required: ["rent"],
    },
    defaults: { rent: 12 },
  },
  {
    id: "estate-list",
    version: 1,
    dataSchema: { type: "array", items: { $ref: structureSchemaId(estate) } },
  },
]);

registry.validate(estate, { rent: 0 }); // 路径 /rent，违反 minimum
```

首版采用 JSON Schema 2020-12 的子集，支持基础类型、对象字段、数组项、范围和长度、正则、枚举、常量、`allOf`、`anyOf`、`oneOf`、`$defs` 和 `$ref`。注册时按版本解析同一注册表内的引用，校验结构及实际初始数据。`get` 返回独立副本。`validate` 返回问题列表，位置使用 JSON Pointer，空字符串表示根；校验不改写输入或填补缺失值。

`uiSchema` 暂按普通 JSON 对象保存，渲染格式由后续编辑器接入确定。结构校验独立于项目、玩法执行和 React。

## 验证

```sh
pnpm --filter @mewvis/gameplay-lab check
pnpm --filter @mewvis/gameplay-lab test
pnpm --filter @mewvis/gameplay-lab test:projects
pnpm --filter @mewvis/gameplay-lab build
pnpm --filter @mewvis/gameplay-lab preview:packed
```

隔离预览使用生产 SDK、文件与数据库服务，目录选择器为测试替身，不访问真实用户项目。基础编辑能力与剩余缺口见[能力盘点](foundations.md)。

创建表单只读取 `app/registry/creation.ts` 的预设与描述，项目仓库通过同一注册创建空白项目，示例声明由玩法直接提供。斗地主和组合计分共用 `game-design/shared/ui/composition/Editor.tsx`，各自提供 `CompositionDesign`。

卡牌能力模块以自己的目标接入主动能力契约，使用共享抽牌和牌区移动原语；配置、引用检查、运行、编辑和面板放在 `game-design/gameplays/card-scoring/extensions/card-abilities/`。命令后的 `afterAdvance` 结算按依赖顺序执行，和原命令处于同一原子操作；组合计分据此处理自己的阶段结束和专注时限。具体语义见[卡牌能力](card-abilities.md)。

棋盘经济以 `board-economy` 登记，实现独立的 `BoardModel / BoardState / BoardCommand / BoardView` 与 `GameRuntime`。从 `game-design/gameplays/board-economy/index.ts` 调用 `createBoardBaseline()`、`newBoardSession()` 和 `advanceBoardSession()`，即可使用内置「港湾地产」在内存中完成一局。该入口依赖配置、校验和执行规则，界面由玩法的 `ui/` 另行导入。

应用记录层为内存对局附加项目标识和时间，通过 `createRecordStore` 保存既有格式的棋盘记录。创建空白棋盘项目仍使用 `createBoardModel()`。基础配置加载时同时执行结构校验和棋盘就绪检查。

棋盘 `ui/presentation.ts` 从已保存命令的前后状态构造展示所用的掷骰、路径和收支帧。`use-board-presentation.ts` 管理播放、跳过、取消和减少动态效果，工作区在文件写入成功后才启动展示，并在播放期间暂停下一条自动命令。关闭、检查、回放、记录切换及后台状态会清理定时器并显示权威快照。收支说明直接来自冻结事件，包含真实支付金额和双方租金转移。

终局 `ui/result.ts` 只从当前可见状态生成摘要，回放早期步骤不会显示未来结果；破产移交通过最后操作前后的归属快照核对，不能把赢家全部地产都当成移交所得。`BoardResult.tsx` 展示结算、终局资产与回放/返回设计入口；只读结果禁用新开对局，新局仍由工作区按当前草稿创建，不修改旧记录或实验样本。

`game-design/gameplays/board-economy/experiments/` 计算实验样本、配对统计和租金扫描，并校验冻结记录。`app/workspaces/board-economy/experiments/` 负责调度、逐局持久化、取消续跑及结果界面。`createRecordStore` 可选记录目录与大小预算，默认仍为 `runs/`、4 MiB；棋盘实验用 `experiments/`、16 MiB。样本复用棋盘运行时及基础策略，读取时重算并用不可变指纹缓存已验证单元；规则指纹变化会失效。只读样本转换为临时 `BoardRecord` 供回放，不调用试玩记录保存。

`rent-scan.ts` 用整数百分之一表示倍率，从冻结基准只派生地产租金，保留原值基准并按实际租金向量去重。实验计划的可选 `scan` 字段沿用当前 v1 格式；校验器重新生成全部派生规则并核对，缓存签名包含扫描配置。扫描复用现有调度与持久化，按唯一规则计算 240 局预算；统计按倍率映射到唯一规则，趋势图在无成功样本处断开，配对差异仅使用与基准都成功的同种子样本。
