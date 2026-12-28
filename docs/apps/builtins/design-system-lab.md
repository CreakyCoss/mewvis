# 设计系统 · @mewvis/design-system-lab

在应用列表里打开「设计系统」，可查阅[视觉系统](../../architecture/design-system.md)的变量、试用基础组件，并在「山野手记」里对照实际效果。应用默认启用，位于「调试台」之后。

## 试调一套样式

1. 在「设计总览」顶部选择「海蓝」，打开「试调样式」，把界面密度调为「宽松」。窄窗口中先关闭面板，再看预览。
2. 在「间距与尺寸」查看 `--control-height`，常规控件现在高 40 px。在「基础组件」切换焦点、按下或禁用状态，试用选择器、菜单和对话框。
3. 打开「明暗对照」并选择「表单」。在任一侧修改标题和封面，两边会同步更新。保存后可以在「知识库」打开、收藏笔记，也可以切到「对话」查看示例引用。
4. 点击顶栏「仅预览」或试调面板的「还原宿主样式」，即可重新跟随宿主。还原样式会保留当前示例内容。关闭应用后试调和示例数据都会重置。

## 试调与全局外观

设计系统默认跟随工作台已应用的外观。试调只影响当前应用，参数和示例内容不会传到设置页。要更改全局外观，请在「设置 → 外观」中单独选择预设或调整参数，确认预览后点击「应用样式」。

## 查阅与复用

- 「色彩」按用途展示语义色，点击变量名或色值即可复制。开发时优先使用 `--primary`、`--foreground` 等语义变量，主题色阶仅供取样。
- 「文字排版」「间距与尺寸」「圆角与阴影」用浏览器计算后的值展示当前主题。「交互动效」可播放时长示例，开启系统的减少动态效果选项后会停用播放。
- 「基础组件」底部可展开「查看组件用法」，复制按钮、输入框和开关的 React 示例。组件来自 `design-system/components`，场景和调节控件由 `design-system/preview` 提供。

「宿主样式」直接使用工作台当前的主题变量。另一侧使用已保存的预设和自定义色值计算。旧版宿主只提供当前模式的变量时，应用根据主色和尺寸推算另一侧，无法匹配时使用默认预设。

应用的权限声明为空。复制操作通过 SDK 写入剪贴板。若写入失败，应用会自动选中待复制的内容，方便手动复制。笔记、收藏和对话仅使用内存中的示例数据，无需连接模型、文件或用户知识库，也不会保存系统外观。

## 本地开发

在仓库根目录执行 `pnpm --filter @mewvis/design-system-lab dev` 可以单独预览。使用以下命令校验配置、测试主题映射并检查宿主沙箱中的实际产物。

```sh
pnpm --filter @mewvis/design-system-lab check
pnpm --filter @mewvis/design-system-lab test
pnpm --filter @mewvis/design-system-lab build --target dsh
pnpm --filter client test:app-host:design-system:browser
pnpm --filter client test:settings:appearance:browser
```

浏览器测试使用本机 Playwright，支持用 `MEWVIS_VIEW_TEST_BROWSERS=chromium,webkit` 同时检查两种引擎。内置应用的登记和打包流程见[应用宿主](../host.md)。
