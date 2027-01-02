# SDK 使用规范

## 查找当前可用的接口

从项目依赖的 `@mewvis/plugin-sdk` 开始。查看包内 `package.json` 的 `exports`，再读对应入口的 `types` 声明。配置类型查 `@mewvis/plugin-dev` 的 `PluginConfig`。仓库内对应目录为 `packages/plugin/sdk/` 和 `packages/plugin/dev/`。宿主编辑器中通过 SDK 查询工具获取可用模块和声明。

## 接入宿主

- 页面使用 SDK 公开的浏览器子路径。宿主扩展使用服务端入口。避免导入宿主源码、直接访问内部存储或自行实现通信协议。
- 按功能申请最少的 `permissions`。`agentAccess` 单独限制应用内 Agent 的可访问范围，未声明的能力默认关闭。应用运行权限和开发助手的权限相互独立。
- 应用数据使用 `@mewvis/plugin-sdk/data` 的 `storage`，需要 `application-data`。先完成异步读取并检查数据格式再写入。区分没有数据、读取失败和格式不兼容，避免用初始值覆盖旧数据。
- 提供服务时，在 `plugin.config.ts` 的 `services` 指向 `./plugin/services.ts`，使用 `@mewvis/plugin-sdk/services` 定义方法、描述、版本、受众和默认状态。`entry` 指向 `./plugin/index.ts` 并注册实现。`host-chat` 对工作区对话开放，`application` 对声明依赖的受信任页面开放。
- 页面需要调用服务时，使用 `requires: [{ service: "rss.articles", major: 1, methods: ["search"] }]` 逐项声明。允许缺失的功能放入 `optional`。通过 `getApplicationHost().services` 检查方法可用性再调用。当前使用只读服务，受限引用仅在返回它的页面或对话中有效。
- 应用工作区通过 `data` 的 `workspaces` 管理，需要 `application-workspaces`。对话通过 `@mewvis/plugin-sdk/chat` 接入，需要 `chat`，React 页面可组合 `chat/react`。只在明确操作后创建会话，重新打开时恢复已有会话，切换时释放旧订阅。
- 拒绝授权、取消和调用失败都要给出可恢复的状态。保留未提交的输入，避免重复写入或无限重试。不要把密钥、令牌或完整私有数据写入页面源码、日志或错误提示。

## 页面外观与内部工具

- 从 `@mewvis/plugin-sdk/browser` 导入 `appearance`，通过 `get()` 读取当前模式和公开变量，通过 `subscribe(listener)` 跟随变化，卸载时取消订阅。仅声明 `appearance.read` 的内置页面可以读取两套已应用配置。普通页面直接使用主题变量即可。
- `defineTool` 注册的内部工具默认按工作区限制 Agent 调用。参数需携带当前应用的 `workspaceId`。无需工作区的工具显式声明 `scope: "global"`。作用域不增加工具权限或对外可见性。

## 工作区引用

在 `plugin.config.ts` 设置 `references: "./plugin/references.ts"`，通过 `@mewvis/plugin-sdk/references` 的 `defineReferences` 导出数组。每个入口用稳定的 `id`，用 `label` 定义斜杠后的名称，用 `services` 指定本插件面向 `host-chat` 的方法名。只提供跨应用服务时可以省略 `references`。

```ts
import { defineReferences } from "@mewvis/plugin-sdk/references";

export default defineReferences([
  {
    id: "subscription",
    label: "订阅源",
    icon: "rss",
    services: ["rss_articles_search", "rss_articles_read"],
    levels: [{ label: "选择订阅源", method: "rss_subscriptions_list", value: "sourceRef", title: "source" }],
  },
]);
```

省略 `levels` 时可直接引用。每级选择器绑定一个低风险列表方法。返回对象时用 `collection` 指定数组属性，子级通过 `parentField` 传入上级 ID。宿主校验整条路径，将末级 ID 写入目标方法的 `resource` 字段。后续详情方法使用 `requiresReference` 限定为当前范围返回过的记录。服务端实现仍需核对资源归属。

编辑器支持 `plugin/` 和 `main/server/` 下的 JS、TS 模块、静态相对导入、Node 内置模块与服务端 SDK。编辑器中的服务和引用声明使用静态字面量数组。需要计算声明、第三方包、Agent 或界面扩展时用 CLI 构建，再由插件管理页审核安装。Node 代码以当前系统用户的权限运行，独立进程只隔离生命周期。
