# 游戏沙盘 v1 架构

[使用说明](../README.md) · [重构验收](./roadmap.md) · [应用入口](../main/app/App.tsx)

项目长期保存的是游戏文档和自有资源。打开和运行一个已保存项目，只需要项目仓库、对应的逻辑模块和消费公开接口的界面。项目不记录曾经使用的模板、预设、编辑器实现或玩家画面。

## 目录和依赖

| 模块                                    | 负责                                                   | 允许依赖                                           |
| --------------------------------------- | ------------------------------------------------------ | -------------------------------------------------- |
| [editor](../main/editor/index.ts)       | 文档、引用、编辑命令、编译、查询、逻辑时间、执行和事务 | 内核依赖协议和扩展接口。各逻辑模块只使用公开接口   |
| [templates](../main/templates/index.ts) | 模板清单、创建输入、游戏工厂、场景工厂和资源来源       | editor 公开协议与自身的构造函数                    |
| [renderer](../main/renderer/index.ts)   | 简单和高级编辑、玩家视图、规则库、试算面板             | editor 数据协议、自己的接入契约与视图库            |
| [app](../main/app/App.tsx)              | 页面、项目库、创建流程、存储、会话、历史和资源版本     | 按职责使用前三者的公开入口。只有 host 访问宿主 SDK |

```text
main/
  editor/
    protocol/                 Game、命令、诊断、运行类型、JSON Schema
    extension.ts              模块、组件和行为的扩展接口
    kernel/                   document、registry、validation、references
                              editing、compile、runtime
    modules/                  core、grid、graph
    index.ts                  createEditor
  templates/
    contracts.ts              清单及两类请求与产物
    catalog.ts                校验目录、输入和返回值
    presets/                  仅供模板复用
    board/  tower-defense/  story/
  renderer/
    contracts.ts              EditHost、PlayHost、TrialHost、ActiveEditor
    registry/                 编辑字段、属性面板、画布、玩家区域
    views/                    simple、advanced、player、grid、graph、shared
    rule-library/             纯数据和命令生成
    tools/  theme/            试算与视图样式
    player.ts  index.ts       独立玩家与完整界面
  app/
    bootstrap/                选择模块、模板和界面，注入服务
    host/                     SDK 与目录、文件、存储接口
    ui/                       应用层共用对话框
    projects/                 探索与详情、项目库、封面、创建、登记、编解码、读写
    workbench/                工作台、切换项目、实时试玩、编辑会话与恢复
    play/                     运行会话、复测、对照、玩家与试算适配
    App.tsx                   页面组合和会话切换
```

边界检查覆盖静态与动态导入、类型导入、转出和传递路径。另有独立打包试验，同时检查构建所触达的模块和最终保留的代码。详见[依赖检查](../test/architecture/check-boundaries.mjs)、[六个打包入口](../test/architecture/bundles.test.mjs)和[接口类型反例](../test/architecture/ports.ts)。

## 无界面引擎

[注册入口](../main/app/bootstrap/index.ts)显式装配逻辑模块。仅使用 core 时也可以创建、校验、编译和启动空白游戏。

```ts
import { createEditor } from "./editor";
import { core } from "./editor/modules/core";

const editor = createEditor({ modules: [core] });
const game = editor.createBlank({ title: "练习" });
const parsed = editor.parse(editor.serialize(game));
if (!parsed.ok || parsed.readOnly) throw new Error("无法编辑");
const plan = editor.compile(parsed.game);
const opening = editor.start(plan, { runId: "demo", seed: 42 });
const visible = editor.query(plan, opening.run);
```

- [Game](../main/editor/protocol/model.ts) 定义入口场景、模块主版本、游戏参数、全局变量、公共属性、原型、整局规则和可选逻辑时钟。Scene 持有组件树、本关参数、局部属性、规则和可选作者提示。局部属性不能遮蔽公共属性。参数引用显式区分 game 和 scene。
- [core](../main/editor/modules/core/index.ts) 提供根、容器、物品、值操作、信号、任务、原型实例、选择、结算与切关。[grid](../main/editor/modules/grid/index.ts) 提供地图、路线、格子、单位、位置和移动。[graph](../main/editor/modules/graph/index.ts) 管理流程、段落、选项与进入事件。收费、波次、奖励和结局由普通游戏规则组合。
- [注册表](../main/editor/kernel/registry/index.ts) 核对模块版本、依赖、字段、读写权限和前置能力。按种类和完整类型名查找实现。声明了 `fields` 的行为只接受其中列出的参数。比较中的“不等于”使用 `ne`，数值写入用 `overflow` 选择 `clamp` 或 `reject`。校验器从实际使用处推导依赖。新的装配生成新的引擎，编译计划与运行快照不能跨引擎使用。
- [对象检查](../main/editor/kernel/inspection.ts) 将 `describe()` 提供的只读目录应用到选中对象。`inspect(game, target)` 返回合法子项、可用行为、引用、候选对象和诊断。规则归属和能力判断由菜单与提交校验共用。编辑会话在同一份只读快照中复用查询结果。
- [编辑](../main/editor/kernel/editing/index.ts) 在工作副本上执行单条或整批命令。`planIds` 为同一版文档规划身份，[引用索引](../main/editor/kernel/references/index.ts) 区分节点、参数、属性、资源和作者提示。复制或导入时按类型改写引用。规则顺序、文案和信号名不会被当作对象 ID 批量替换。
- [校验](../main/editor/kernel/validation/index.ts) 分别说明哪些问题阻止提交、保存或试玩。结构损坏的项目拒绝打开。未知模块或不能安全回写的提示保留原文件并按只读处理。缺少必要目标的草稿可以保存，在补齐前不能试玩。

## 从创建到保存

[模板契约](../main/templates/contracts.ts) 将整局工厂和场景工厂分开。清单给出两类入口、输入限制、封面、依赖及资源来源。可选的 `guide` 说明玩法和可编辑范围，`openings` 为同一组输入提供多种取值。首项使用标准值，目录在注册时验证标识、类型和范围。自定义开局沿用相同输入约束。用模板创作、立即试玩和新建本地项目共用 [creation](../main/app/projects/creation.ts)。保存与复测读取已接收的内容，打开目录不调用模板工厂。

插入场景时，工作台取得编辑版本，规划场景 ID，创建服务读取片段与图片，分配本项目资源身份。引擎通过 `importScene` 一次性重连引用。工作台保存这次生成的候选和相同的资源版本，确认后合为一条历史。取消或过期的确认不会重新执行生成。普通界面提交不能绕开带资源的导入流程。

[项目格式](../main/app/projects/project.schema.json) 要求 `formatVersion: 1`、`name`、`assets` 和 `game`，可选的 `cover` 保存来源、焦点及缩放。`name` 用于项目库，`game.title` 用于游戏。物理目录属于宿主工作区，改名不会自动搬移目录。参见[空白样例](../test/fixtures/blank-project/project.json)和[含图片样例](../test/fixtures/template-project/project.json)。

[封面](../main/app/projects/artwork.ts) 从入口场景推导默认构图和场景取景。也可用 `assetId` 引用项目清单中的图片。项目只记 `art`、`scene` 或 `asset` 这三种来源，焦点坐标范围为 0 到 100，缩放范围为 100% 到 210%。封面读取不依赖模板目录。项目库只为当前展示的至多三个项目加载封面所需的资源，读取封面不更新最近使用时间。打开和保存使用完整资源清单。

[仓库](../main/app/projects/repository.ts) 将登记现有目录与独占创建分开。首次保存使用 `reserve → publish`，已有项目使用 `open → save`。打开时 [codec](../main/app/projects/codec.ts) 解析项目封装，引擎校验其中的游戏值。使用 [disk](../main/app/projects/disk.ts) 核对原文、文件状态和资源内容，先写新资源，再以预期修改时间提交主文件。写入回执丢失时先读取核对。不能证明是否成功时提示核实，禁止盲目覆盖。最近列表更新失败不会抹掉已成功的保存。

## 编辑与显示

[编辑会话](../main/app/workbench/edit-session.ts) 持有项目内容、绑定、编辑版本、选中目标、历史、待确认候选和保存基线。引擎只计算候选。界面只提交命令。简单和高级视图切换不会启动另一份编辑历史。

| 接口                                 | 约定                                                                         |
| ------------------------------------ | ---------------------------------------------------------------------------- |
| `EditHost.read / subscribe`          | 读取当前文档、诊断、资源和绑定到这一版本的只读查询                           |
| `submit / preview / accept / cancel` | 按会话、修订号和目标代次核对请求。确认只接受已预览的候选                     |
| `focus / reveal / endGroup`          | 工作台切换目标和模式，连续输入共用一次撤销                                   |
| `ActiveEditor.finishInput`           | 组合输入尚未结束、正在拖动或字段无效时先中止页面切换                         |
| `AssetReader.acquire`                | 用逻辑 ID 取得当前版本的临时 URL。取消或卸载时释放，旧局仍持有自己的图片版本 |
| `PlayHost.read / subscribe / send`   | 只发布可见状态、命令、合法手选候选和操作回执。玩家无法读取完整文档或触发编辑 |
| `EditSnapshot.opening`               | 提供入口场景可选操作与独立的首步试算，从相同开局检查每次操作                 |
| `EditorSurface.stage / trial`        | 工作台传入实时画面和试算入口。简单与高级视图共用画面位置和编辑会话           |
| `ActiveEditor.openRuleLibrary`       | 高级视图向工作台提供规则库入口，规则模板由 renderer 管理                     |
| `TrialHost`                          | 在独立运行会话中记录观察值、对照操作和回退。关闭试算不会写回主局             |

[简单视图](../main/renderer/views/simple/SimpleEditor.tsx) 读取作者公开的参数、初值和配置。直接绑定参数时编辑参数源。高级编辑支持单独解除某个引用。流程图排版存入 `authoring.positions`，地图实际位置通过游戏命令修改。视图按精确类型、声明能力和通用回退匹配，冲突由显式偏好或通用视图处理。

简单编辑按 `authoring.fields` 中的组名排列。形如「防塔 / 中线炮塔」的组名可分成页签和对象，普通组名直接展示。选择对象时通过绑定和引用报告查找相关字段和规则。[开局试算](../main/app/play/opening-probe.ts) 只查看引擎发布的命令和可见变化，标注随机示例，手动选目标留给详细试算。调整建议只针对可验证的必需条件和可编辑参数，经正常编辑命令提交。

[高级规则库](../main/renderer/rule-library/index.ts) 和 [模板构造函数](../main/templates/presets/index.ts) 互不导入。应用预设后写入可独立编辑的普通规则。规则库会识别已经存在的等价规则，遇到不同实现时可以先比较再添加。

编辑与图片使用同一套最多 150 步的撤销历史。撤销和重做递增修订号。脏状态按当前内容与基线比较。首存保留历史，另存成功后切换到新的项目身份，清空原项目的编辑历史和运行进度。保存期间发生的后续编辑保留在工作台。[私有恢复队列](../main/app/workbench/recovery.ts) 在最后一次有效修改后延迟约 700 毫秒写入。恢复时以独立草稿打开。

## 运行与复测

[运行内核](../main/editor/kernel/runtime/index.ts) 接受外部命令或明确的逻辑刻数。一次命令或一刻对应一笔事务。动作只能通过受控写接口更改状态。失败时丢弃本次状态、任务、实例身份和随机进度。多刻推进只保留已成功的前缀。

整局和场景各有任务队列。整局任务只使用全局数据。场景任务跟随本关进度，离开时暂停，重置时清除。首次进入和重置时依次处理进入事件与组件初始事件，恢复场景时不重建实例。目标选择区分固定节点、原型实例和容器成员。手选在提交时重新检查，按候选顺序结算。批量结算先汇总整数增减，再统一处理边界。

[应用入口](../main/app/App.tsx) 为每个模板保留一局临时试玩，匹配模板版本和开局输入。转入工作台时移交这局游戏，首次保存前不创建项目目录。项目切换时暂停离开的会话，保留各自的撤销历史和运行状态。关闭应用后可恢复已落盘的编辑草稿，运行进度只保存在内存中。

[玩家视图](../main/renderer/views/player/Player.tsx) 按可见区域选择布局。单一剧情区域使用对话布局，单路线地图和嵌入式地图使用底部操作区，多路线地图宽屏使用侧栏。自定义区域保留注册视图。玩家可回报选中的可见对象标识，工作台在用户点击编辑时定位节点或原型。玩家没有编辑能力。

[运行会话](../main/app/play/run-session.ts) 冻结本局内容，负责计时、暂停、自动操作、命令历史与检查点。退一步从旧状态派生新运行身份。相邻逻辑刻可共享状态检查点，变化和抽样仍按发生顺序保留。

[复测](../main/app/play/replay.ts) 从原始种子启动当前版本，按规则来源、场景代次、对象身份和可验证的实例来源重新匹配。比较候选、选择方式、数量、顺序及随机抽样。遇到命令缺失、不可用或抽样分歧时停在首个差异，保留旧局和已经通过的步骤。收支记录按来源、对象、字段与出现次序对照。

[实时试玩](../main/app/workbench/LiveStage.tsx) 和独立画面共用运行会话与计时控制。工作台接受影响玩法或资源的变更后，使用[自动复测](../main/app/play/retest.ts) 保留完整基准记录，包括本次未能重放的后续步骤。修正或撤销后可以重新跑这些步骤。玩家继续操作或回退后，下次复测采用新路线。更换封面、修改编辑器排版不会触发复测。

## 扩展入口

- 新增一种能用现有逻辑表达的玩法，增加模板目录与测试，在模板导出和应用装配中登记。
- 新增通用组件或行为，实现 [LogicModule](../main/editor/extension.ts) 并在装配时显式启用。示例见[区域和传送扩展](../test/fixtures/extensions.ts)。
- 新增专用画布、属性面板、控件或玩家区域，在 [renderer 注册表](../main/renderer/registry/index.ts) 提供对应位置、类型或能力。也可以在装配时直接替换完整 renderer。参考[换装测试](../test/renderer/replace.test.mjs)。
- 新增一键规则，仅修改规则库及对应测试。模板中已生成的规则不会跟着变化。
- 替换项目目录或存储介质，集中处理宿主接口、仓库和一致性试验。逻辑模块仍只处理游戏值。
