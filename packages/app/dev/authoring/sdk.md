# SDK 使用规范

## 查找当前可用的接口

从项目依赖的 `@mewvis/app-sdk` 开始。查看包内 `package.json` 的 `exports`，再读对应入口的 `types` 声明。配置类型查 `@mewvis/app-dev` 的 `ApplicationConfig`。仓库内对应目录为 `packages/app/sdk/` 和 `packages/app/dev/`。宿主编辑器中通过 SDK 查询工具获取可用模块和声明。

## 接入宿主

- 页面使用 SDK 公开的浏览器子路径。宿主扩展使用服务端入口。避免导入宿主源码、直接访问内部存储或自行实现通信协议。
- 按功能申请最少的 `permissions`。`agentAccess` 单独限制应用内 Agent 的可访问范围，未声明的能力默认关闭。应用运行权限和开发助手的权限相互独立。
- 应用数据使用 `@mewvis/app-sdk/data` 的 `storage`，需要 `application-data`。先完成异步读取并检查数据格式再写入。区分没有数据、读取失败和格式不兼容，避免用初始值覆盖旧数据。
- 应用工作区通过 `data` 的 `workspaces` 管理，需要 `application-workspaces`。对话通过 `@mewvis/app-sdk/chat` 接入，需要 `chat`，React 页面可组合 `chat/react`。只在明确操作后创建会话，重新打开时恢复已有会话，切换时释放旧订阅。
- 拒绝授权、取消和调用失败都要给出可恢复的状态。保留未提交的输入，避免重复写入或无限重试。不要把密钥、令牌或完整私有数据写入页面源码、日志或错误提示。
