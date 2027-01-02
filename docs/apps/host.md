# 应用宿主

宿主通过统一清单发现插件，按声明加载页面、Agent 模块和服务。Cordis 负责隔离服务实例、注入依赖和释放资源。插件作者直接使用 `@mewvis/plugin-sdk`。

## 本地应用项目

在「应用」页点击「创建应用」即可创建或打开本地项目。选择空目录会在原地创建项目，选择普通非空目录会在其中新建同名子目录。目标已存在时会提示更名或选择已有项目。未指定目录时默认保存到用户主目录下的 `Mewvis/Projects`。

- 新建时有「数据管理」和「AI 对话」两种模板。默认的数据管理模板提供可编辑、筛选和搜索的待办清单。对话模板使用宿主模型和独立的应用工作区，首次打开时由用户新建对话，后续可继续历史对话。
- 已有项目直接选择含 `package.json`、`plugin.config.ts`、`tsconfig.json` 和 `main/` 的项目根目录。编辑器会识别项目并隐藏模板选择，首次打开时登记工作区，不覆盖项目源码。共享已有工作区需要用户确认。支持范围见[应用工程](development.md#本地应用模板)。
- 「我的应用」列出项目。没有运行版本时，单击卡片进入编辑器。已保存版本的项目可通过「更多操作 → 打开项目」继续编辑。
- 「应用库」展示启用的页面和可运行的项目。纯页面项目保存后即可运行。包含后台模块或跨插件依赖的项目需要在编辑器中点击「发布插件」，核对权限和源码后确认「信任并发布」。页面仍从原项目卡片打开，无页面的服务在插件管理中查看。首页只展示用户固定的应用，右下角的图标可以添加或移除，首页内可拖动排序。
- 创建时点击图标或封面缩略图，可选预设或上传不超过 12 MB 的 PNG、JPEG、WebP 或 SVG 图片。上传图片在本机居中裁切。创建后，点击编辑器左上角的应用图标，或通过「详情与权限 → 更换图标和封面」修改。
- 图标和封面保存在项目的 `assets/` 中，`plugin.config.ts` 记录相对路径。图片缺失时显示通用占位。切换源码版本时保留当前图片。
- 编辑器自动保存源码，用户可以单独更新预览、保存运行版本或回退。预览和正式运行分别保存应用数据、工作区与聊天记录。打开已有项目或更改权限时，宿主会在运行前列出需要确认的权限和 Agent 访问范围。
- 宿主通过内置服务 `@mewvis/application-projects` 管理项目，用 `.workshop/` 保存版本记录和构建快照。不要编辑这些文件。原应用工坊保持独立，编辑器不会自动转换使用 `source/` 的旧项目。
- 编辑器复用宿主 Agent。内置的 `app-project-authoring` 读取 plugin-dev 的[应用开发规范](development.md#应用开发规范)，补充当前工作区的编辑、查询和预览限制。只有用户能把版本保存到应用库。应用自身的聊天会话不会继承开发规范和开发工具。

## 运行时分层

宿主用包名识别插件。`apps/plugins/registry.json` 的 `plugins` 列出内置插件目录，构建后生成带包名、分类和模块标志的索引。插件管理页按安装路径合并同一个包的页面和模块。应用库只展示提供独立页面的插件。

- `@mewvis/plugin-dev` 校验 `plugin.config.ts`，构建安装包和对应的运行时入口。
- `@mewvis/plugin-host` 管理模块装载、能力路由和授权范围。
- `@mewvis/plugin-runtime` 在独立进程运行 Node 入口，按插件隔离工具、技能、设置和数据访问。
- `@mewvis/plugin-contracts` 定义跨进程调用契约。宿主和插件通过 `@mewvis/plugin-sdk` 的相应入口使用这些能力。
## 原生 Mewvis 包

Mewvis 包通过自己的清单暴露 Cordis 应用入口：

```json
{
  "name": "@mewvis/example",
  "type": "module",
  "mewvis": {
    "app": {
      "version": 1,
      "entry": "./index.js"
    },
    "permissions": ["network", "application-data"]
  }
}
```

开发时使用 `defineApplication` 注册服务和工具，安装包中的 `mewvis.app` 由构建工具生成。`mewvis.ui` 对应独立页面，`mewvis.contributes` 描述宿主扩展模块。

插件必须声明所需的 `permissions`。没有权限需求时填空数组。`category` 只影响管理页分组。宿主在安装、加载和实际调用时分别检查清单、身份和权限。
## 开发流程

默认 React 脚手架由 [应用工程工具链](development.md) 管理。在 `apps/client` 运行 `pnpm app:create -- /absolute/path/my-application --name @example/my-application --local`，然后在新项目安装依赖。`--local` 使用当前检出的 SDK 和工具链。

`pnpm dev` 开发，`pnpm check` 检查，`pnpm build` 构建。页面位于 `main/App.tsx`，可选 Node 工具位于 `plugin/tools.ts`。权限与能力统一在 `plugin.config.ts` 声明，由其生成安装清单。

所有模板共用 `plugin.config.ts`。配置只支持静态字面量。受信任的构建流程会加载声明的工具和服务模块，安装时只接收已构建的包。
内置应用由 `apps/plugins/registry.json` 中的 `plugins` 数组显式登记。数组项是 `apps/plugins/builtins` 下的一级目录名，例如 `"story"`。构建按数组顺序校验和打包这些应用，并将登记配置复制到产物根目录。应用库按此顺序展示可运行的内置应用，例如默认启用的[设计系统](builtins/design-system-lab.md)排在调试台之后。其他应用排在登记应用之后，按应用 ID 排序。外部安装的同 ID 版本沿用原内置应用的位置。旧产物没有登记配置时，沿用按应用 ID 排序。

新增目录后需将目录名加入此配置，未登记的目录不会进入内置应用包。删除条目并重新构建后，该应用也不会随新版 Runtime 发布。配置中允许空数组；目录名重复、应用 ID 重复、目录名无效或目录不存在都会使构建失败。

持久配置使用 SDK 的 `defineSettings`。Schema 默认值是基础层，应用默认值是组合层。桌面宿主按完整应用 ID 隔离 `apps/<namespace>/settings.yaml`，文件内按设置 namespace 保存用户覆盖及 `$version`，同时维护格式标记。工具注册前按序迁移用户层；缺少迁移或版本过新都会明确启动失败。

## 内置调试台

[调试台](builtins/chat-playground.md)以能力展厅展示聊天、工具与技能、权限审批、应用数据与工作区、内嵌视图和宿主集成。每个示例提供运行入口、实际结果与接入代码，并保留共享会话、默认／组合 Chat 和会话检查。它仅打包为 Mewvis 应用，默认启用，但用户保存的启用设置优先。示例还提供基于现有 1420 开发服务的预览。

## 数据与界面

应用数据根目录保留宿主的 `registry.json`，每个应用的配置、SDK 数据库、默认工作区和外部安装包统一归入完整应用 ID 对应的目录。安装包位于 `package/`，可以独立升级和卸载。详见[持久化与工作区](data.md)。包可通过 `mewvis.ui` 增加沙箱页面，详见[应用界面协议](ui.md)。

内置桌面对话不加载应用。应用对话仅加载所属应用，并结合分配的内置工具使用；从宿主历史重新打开仍保留同一归属。

## 独立构建

`packages/plugin/runtime` 以私有工作区包 `@mewvis/plugin-runtime` 提供宿主 API，Runtime 通过包名导入。执行 `pnpm --filter @mewvis/plugin-runtime build` 生成库模块及 `dist/service.mjs`、`dist/migrate-layout.mjs`，不依赖桌面项目的构建命令。

内置应用由 `apps/plugins` 中的 `@mewvis/builtin-plugins` 包管理，执行 `pnpm --filter @mewvis/builtin-plugins build` 输出到该模块的 `dist/`；文档生成脚本位于 `apps/plugins/scripts/docs/`。应用 Chat UI 仍由 client 中的共享 React 实现构建。Runtime 构建最后将宿主和内置应用产物复制到自己的 `dist/app-host`、`dist/apps`，保持分发和运行时路径不变。
