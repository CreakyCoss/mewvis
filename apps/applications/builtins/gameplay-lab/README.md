# 游戏沙盘

在工坊打开游戏沙盘，在项目库点「新建项目」，然后在弹窗中填写名称并选择存放目录。创建后会直接进入场景编辑器。创建时可以选择棋盘、塔防或文字冒险模板，也可以直接创建空白场景。

编辑完成后点「保存」。项目内容写入所选目录下的 `<项目名称>/scene.json`，再次打开应用时，在左侧选中项目，再点「打开项目」继续编辑。场景文件包含 `editorId` 和 `scene`，可在文本编辑器中查看和修改。试玩会单独运行当前场景，试玩中的状态变化不会写入项目。

原玩法工作区已退役，旧格式的项目目录和文件仍保留在原位置。

## 目录

- `main/App.tsx` 提供项目入口，`main/repository.ts` 负责目录选择、打开和保存。
- `main/templates/` 提供创建项目时使用的场景模板。
- `main/editor/core/` 定义场景协议、校验和规则运行。
- `main/editor/editors/` 注册组件、行为和规则预设。
- `main/editor/shell/` 提供通用编辑和试玩界面。

## 本地检查

```sh
pnpm --filter @mewvis/gameplay-lab check
pnpm --filter @mewvis/gameplay-lab test
pnpm --filter @mewvis/gameplay-lab test:projects
pnpm --filter @mewvis/gameplay-lab build
pnpm --filter @mewvis/gameplay-lab preview:packed
```

打包预览使用临时目录和工作区宿主，适合验证创建、保存和重新打开项目。
