import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Info, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { ActionMenu, type Action } from "design-system/components/action-menu";
import { DataList } from "design-system/components/collection/selection-list";
import { ConfirmDialog } from "design-system/components/confirm-dialog";
import { FormDialog } from "design-system/components/form-dialog";
import { Flex } from "design-system/components/layout/flex";
import { Page } from "design-system/components/layout/page-layout";
import { PageHeader } from "design-system/components/page-header";
import { SettingsRow } from "design-system/components/settings-row";
import { Button } from "design-system/components/ui/button";
import { Switch } from "design-system/components/ui/switch";
import { Tabs, TabsContent } from "design-system/components/ui/tabs";
import { ApplicationIcon, type ApplicationId } from "./ApplicationIcon";
import { BrowseFilters, BrowseResults } from "./Browse";
import type { ScenarioProps } from "./catalog";

type Application = {
  id: ApplicationId;
  name: string;
  description: string;
  tools: string[];
  granted: string[];
  enabled: boolean;
  source: "内置应用" | "社区市场" | "本地目录";
};
function application(
  id: ApplicationId,
  name: string,
  description: string,
  tools: string[],
  enabled = true,
  source: Application["source"] = "内置应用",
): Application {
  return { id, name, description, tools, granted: tools.filter((tool) => tool !== "执行命令"), enabled, source };
}

const builtins = [
  application("knowledge", "知识库", "管理文档、索引和检索任务", ["检索知识库", "导入文档", "读取工作区文件"]),
  application("workshop", "应用工坊", "创建、调试并打包子应用", [
    "管理应用项目",
    "读取工作区文件",
    "写入工作区文件",
    "执行命令",
  ]),
  application("movie", "影视工坊", "编写剧本，制作分镜与镜头素材", [
    "管理分镜",
    "生成图像",
    "读取工作区文件",
    "写入工作区文件",
  ]),
  application("study", "学习助手", "制定学习计划，跟踪课程进度", ["读取学习记录", "检索知识库"]),
  application("story", "故事助手", "整理人物、世界观和章节大纲", ["更新故事章节", "检索知识库"]),
  application("debug", "调试台", "检查工具调用与运行记录", ["读取工作区文件", "执行命令"], false),
  application("design", "设计系统", "浏览主题、组件和交互示例", [], false),
];
const marketplace = [
  application("clip", "网页摘录", "将选中的内容收藏到知识库", ["导入文档"], true, "社区市场"),
  application(
    "trans",
    "文档翻译",
    "翻译项目文档并保留原有格式",
    ["读取工作区文件", "写入工作区文件"],
    true,
    "社区市场",
  ),
];
const local = application(
  "notes",
  "随手记",
  "记录灵感并整理为工作区笔记",
  ["读取工作区文件", "写入工作区文件"],
  false,
  "本地目录",
);
const tabs = ["已安装", "社区市场"];
type Editor = { item: Application; mode: "应用详情" | "工具权限" | "导入本地应用" | "安装应用" };

function AppEditor({ editor, close, save }: { editor: Editor; close: () => void; save: (app: Application) => void }) {
  const { item, mode } = editor;
  const installing = mode === "安装应用" || mode === "导入本地应用";
  const [enabled, setEnabled] = useState(item.enabled);
  const [granted, setGranted] = useState<string[]>(installing ? [] : item.granted);
  return (
    <FormDialog
      open
      title={mode}
      icon={<ApplicationIcon app={item.id} />}
      description={item.name + " · " + item.source}
      onRequestClose={close}
      onSubmit={() => (mode === "应用详情" ? close() : save({ ...item, enabled, granted }))}
      submitLabel={mode === "应用详情" ? "完成" : installing ? "安装应用" : "保存权限"}
    >
      {mode === "应用详情" ? (
        <>
          <p>{item.description}</p>
          <p className="text-muted-foreground">
            {item.enabled ? "已启用" : "已停用"} · 已授权 {granted.length} 项工具
          </p>
        </>
      ) : (
        <>
          {installing && (
            <div>
              <p className="text-label text-muted-foreground">
                {mode === "导入本地应用" ? "示例目录 ~/Mewvis/apps/notes" : item.description}
              </p>
              <SettingsRow title="安装后启用">
                {(props) => <Switch {...props} checked={enabled} onCheckedChange={setEnabled} />}
              </SettingsRow>
            </div>
          )}
          <div className="divide-y">
            {item.tools.map((tool) => (
              <SettingsRow key={tool} title={tool}>
                {(props) => (
                  <Switch
                    {...props}
                    checked={granted.includes(tool)}
                    onCheckedChange={(checked) =>
                      setGranted(checked ? [...granted, tool] : granted.filter((value) => value !== tool))
                    }
                  />
                )}
              </SettingsRow>
            ))}
          </div>
        </>
      )}
    </FormDialog>
  );
}

export function Applications({ scenario, recover }: ScenarioProps) {
  const [items, setItems] = useState(scenario === "empty" ? [] : builtins);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("已安装");
  const [sort, setSort] = useState<1 | -1 | 0>(0);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [removing, setRemoving] = useState<Application | null>(null);
  const market = tab === "社区市场";
  const existing = (id: ApplicationId) => items.find((item) => item.id === id);
  const available = scenario === "normal" || scenario === "empty";
  const rows = (market ? marketplace : items).filter((item) =>
    [item.name, item.id, item.description].some((value) => value.toLowerCase().includes(query.trim().toLowerCase())),
  );
  if (sort) rows.sort((a, b) => sort * a.name.localeCompare(b.name, "zh-CN"));
  const SortIcon = sort === 0 ? ArrowUpDown : sort === 1 ? ArrowUp : ArrowDown;
  const importApp = (
    <Button
      disabled={!available || !!existing(local.id)}
      onClick={() => setEditor({ item: local, mode: "导入本地应用" })}
    >
      <Plus aria-hidden />
      {existing(local.id) ? "已导入随手记" : "导入应用"}
    </Button>
  );

  function save(updated: Application) {
    if (existing(updated.id)) {
      setItems(items.map((item) => (item.id === updated.id ? updated : item)));
    } else {
      setItems([updated, ...items]);
      setQuery("");
      setTab("已安装");
      if (scenario === "empty") recover();
    }
    setEditor(null);
  }

  function row(item: Application) {
    const info = () => setEditor({ item: existing(item.id) ?? item, mode: "应用详情" });
    const permission = () => setEditor({ item, mode: "工具权限" });
    const commands: Action[] = [{ id: "details", label: "应用详情", icon: <Info />, onSelect: info }];
    if (item.tools.length)
      commands.push({
        id: "permissions",
        label: "管理工具权限",
        icon: <ShieldCheck />,
        onSelect: permission,
        disabled: !item.enabled,
      });
    if (item.source !== "内置应用")
      commands.push({
        id: "remove",
        label: "卸载应用",
        icon: <Trash2 />,
        destructive: true,
        onSelect: () => setRemoving(item),
      });
    return (
      <div className="app-example-row" data-market={market || undefined}>
        <button
          type="button"
          className="app-control-focus flex min-w-0 cursor-pointer items-center gap-3 rounded-control text-start hover:text-primary"
          aria-label={item.name + "详情"}
          onClick={info}
        >
          <ApplicationIcon app={item.id} />
          <span className="grid min-w-0 gap-0.5">
            <span className="text-body font-medium">{item.name}</span>
            <span className="text-caption text-muted-foreground">{item.description}</span>
          </span>
        </button>
        {market ? (
          <Button
            variant="outline"
            disabled={!!existing(item.id)}
            onClick={() => setEditor({ item, mode: "安装应用" })}
          >
            {existing(item.id) ? (
              "已安装"
            ) : (
              <>
                <Download aria-hidden />
                安装
              </>
            )}
          </Button>
        ) : (
          <>
            <div className="app-example-permission">
              {item.tools.length ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="-ms-2 gap-1.5 text-caption text-muted-foreground"
                  aria-label={item.name + "工具权限，已授权 " + item.granted.length + " 项"}
                  title={item.enabled ? "管理工具权限" : "启用后可更改工具权限"}
                  disabled={!item.enabled}
                  onClick={permission}
                >
                  <ShieldCheck aria-hidden />
                  {item.granted.length} 项<span className="app-example-unit">工具权限</span>
                </Button>
              ) : (
                <span className="text-caption text-muted-foreground">无需授权</span>
              )}
            </div>
            <Flex justify="center" align="center" className="min-h-11">
              <Switch
                aria-label={"启用" + item.name}
                checked={item.enabled}
                onCheckedChange={(enabled) => save({ ...item, enabled })}
              />
            </Flex>
            <ActionMenu label={item.name + "的更多操作"} actions={commands} />
          </>
        )}
      </div>
    );
  }

  return (
    <Tabs className="h-full gap-0" value={tab} onValueChange={setTab}>
      <Page
        width="full"
        header={
          <PageHeader
            title="应用管理"
            variant="plain"
            actions={available && items.length > 0 && importApp}
            toolbar={
              available && (
                <BrowseFilters label="应用" tabs={tabs} count={items.length} query={query} onSearch={setQuery} />
              )
            }
          />
        }
      >
        {tabs.map((value) => (
          <TabsContent key={value} value={value}>
            <BrowseResults
              scenario={scenario}
              recover={recover}
              label="应用"
              filtered={!!query.trim()}
              count={rows.length}
              clear={() => setQuery("")}
              action={importApp}
            >
              <div className="app-example-row app-example-head" data-market={market || undefined}>
                <button
                  type="button"
                  className="app-control-focus app-touch-target inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-tag hover:text-primary"
                  onClick={() => setSort(sort === 1 ? -1 : sort === -1 ? 0 : 1)}
                  aria-label={"应用名称，" + (sort === 1 ? "升序" : sort === -1 ? "降序" : "默认顺序")}
                >
                  应用名称 <SortIcon className="size-icon-sm" aria-hidden />
                </button>
                {market ? (
                  <span>操作</span>
                ) : (
                  <>
                    <span>工具权限</span>
                    <span className="text-center">启用</span>
                  </>
                )}
              </div>
              <DataList label={tab + "应用"} rows={rows} rowKey={(item) => item.id} renderItem={row} />
            </BrowseResults>
          </TabsContent>
        ))}
      </Page>
      {editor && <AppEditor editor={editor} close={() => setEditor(null)} save={save} />}
      {removing && (
        <ConfirmDialog
          open
          title={"卸载" + removing.name + "？"}
          confirmLabel="卸载应用"
          destructive
          description="将从已安装列表中移除应用，并撤销已授予的工具权限。"
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            setItems(items.filter((item) => item.id !== removing.id));
            setRemoving(null);
          }}
        />
      )}
    </Tabs>
  );
}
