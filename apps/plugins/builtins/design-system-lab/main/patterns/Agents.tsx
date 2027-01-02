import { useRef, useState } from "react";
import { ArrowUpRight, BookOpen, Copy, Pencil, Pin, PinOff, Plus, Sparkles, Trash2 } from "lucide-react";
import { ActionMenu } from "design-system/components/action-menu";
import { ConfirmDialog } from "design-system/components/confirm-dialog";
import { FormDialog } from "design-system/components/form-dialog";
import { Flex } from "design-system/components/layout/flex";
import { Grid } from "design-system/components/layout/grid";
import { Page } from "design-system/components/layout/page-layout";
import { Stack } from "design-system/components/layout/stack";
import { PageHeader } from "design-system/components/page-header";
import { Button } from "design-system/components/ui/button";
import { Card } from "design-system/components/ui/card";
import { Checkbox } from "design-system/components/ui/checkbox";
import { Input } from "design-system/components/ui/input";
import { NativeSelect, NativeSelectOption } from "design-system/components/ui/native-select";
import { Tabs, TabsContent } from "design-system/components/ui/tabs";
import { Textarea } from "design-system/components/ui/textarea";
import { BrowseFilters, BrowseResults } from "./Browse";
import { AgentPortrait, portraits } from "./AgentPortrait";
import type { ScenarioProps } from "./catalog";

const categories = ["创作", "研发", "学习"];
const tabs = ["全部", ...categories];
const skills = ["写作润色", "资料检索", "代码审查", "测试设计", "整理笔记", "分镜创作"];
const knowledge = ["创作素材", "项目文档", "课程笔记"];

type Agent = {
  id: number;
  avatar: number;
  name: string;
  category: string;
  description: string;
  skills: string[];
  knowledge: string[];
};

const agents: Agent[] = [
  {
    id: 1,
    avatar: 0,
    name: "写作搭档",
    category: "创作",
    description: "把零散的灵感整理成大纲，帮你推敲措辞和叙事节奏。",
    skills: ["写作润色", "资料检索", "整理笔记"],
    knowledge: ["创作素材"],
  },
  {
    id: 2,
    avatar: 1,
    name: "代码审查员",
    category: "研发",
    description: "检查代码改动，找出边界问题并给出具体的修改建议。",
    skills: ["代码审查", "测试设计"],
    knowledge: ["项目文档"],
  },
  {
    id: 3,
    avatar: 2,
    name: "资料研究员",
    category: "学习",
    description: "对照多份文档，提炼关键结论并标注原文出处。",
    skills: ["资料检索", "整理笔记"],
    knowledge: ["项目文档", "课程笔记"],
  },
  {
    id: 4,
    avatar: 3,
    name: "学习教练",
    category: "学习",
    description: "根据课程进度拆分学习目标，用小测验帮你查漏补缺。",
    skills: ["整理笔记", "资料检索", "写作润色"],
    knowledge: ["课程笔记"],
  },
  {
    id: 5,
    avatar: 4,
    name: "分镜导演",
    category: "创作",
    description: "把剧本拆成镜头，构思景别、机位和画面细节。",
    skills: ["分镜创作", "写作润色"],
    knowledge: ["创作素材"],
  },
  {
    id: 6,
    avatar: 5,
    name: "测试工程师",
    category: "研发",
    description: "梳理核心流程，补充异常场景和可复现的测试步骤。",
    skills: ["测试设计", "代码审查", "整理笔记"],
    knowledge: ["项目文档"],
  },
];

function AgentEditor({
  agent,
  items,
  save,
  close,
}: {
  agent: Agent;
  items: Agent[];
  save: (agent: Agent) => void;
  close: () => void;
}) {
  const [draft, setDraft] = useState(agent);
  const input = useRef<HTMLInputElement>(null);
  const name = draft.name.trim();
  const conflict = items.some((item) => item.id !== draft.id && item.name === name);
  const update = (patch: Partial<Agent>) => setDraft({ ...draft, ...patch });
  const choices = (key: "skills" | "knowledge", label: string, options: string[]) => (
    <fieldset>
      <legend className="mb-1 font-medium">{label}</legend>
      <Stack direction="row" gap="sm">
        {options.map((value) => (
          <label
            key={value}
            className="app-touch-target flex cursor-pointer items-center gap-1.5 rounded-control bg-muted px-2 py-1.5 text-caption has-checked:bg-primary-subtle has-checked:text-accent-foreground"
          >
            <Checkbox
              checked={draft[key].includes(value)}
              onCheckedChange={(checked) =>
                update({ [key]: checked ? [...draft[key], value] : draft[key].filter((item) => item !== value) })
              }
            />
            {value}
          </label>
        ))}
      </Stack>
    </fieldset>
  );
  return (
    <FormDialog
      open
      title={agent.id ? "编辑智能体" : "新建智能体"}
      submitLabel={agent.id ? "保存" : "创建"}
      initialFocusRef={input}
      onRequestClose={close}
      submitDisabled={!name || conflict}
      onSubmit={() => save({ ...draft, name })}
    >
      <Flex align="center" justify="between" wrap gap="sm" role="group" aria-label="选择头像">
        {portraits.map((title, index) => (
          <button
            key={title}
            type="button"
            className="app-control-focus cursor-pointer rounded-full aria-pressed:ring-2 aria-pressed:ring-primary aria-pressed:ring-offset-2"
            aria-label={title}
            aria-pressed={draft.avatar === index}
            onClick={() => update({ avatar: index })}
          >
            <AgentPortrait index={index} />
          </button>
        ))}
      </Flex>
      <div className="grid grid-cols-[minmax(0,1fr)_6rem] items-start gap-3">
        <label className="grid gap-1.5">
          名称
          <Input
            ref={input}
            required
            maxLength={18}
            aria-invalid={conflict}
            value={draft.name}
            onChange={(e) => update({ name: e.target.value })}
          />
          {conflict && (
            <span role="alert" className="text-caption text-destructive">
              已存在同名智能体
            </span>
          )}
        </label>
        <label className="grid gap-1.5">
          分类
          <NativeSelect
            value={draft.category}
            onChange={(e) => update({ category: e.target.value })}
            className="w-full"
          >
            {categories.map((category) => (
              <NativeSelectOption key={category}>{category}</NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
      </div>
      <label className="grid gap-1.5">
        描述
        <Textarea
          value={draft.description}
          maxLength={100}
          rows={2}
          onChange={(e) => update({ description: e.target.value })}
        />
      </label>
      {choices("skills", "关联技能", skills)}
      {choices("knowledge", "知识库", knowledge)}
    </FormDialog>
  );
}

export function Agents({ scenario, recover }: ScenarioProps) {
  const [items, setItems] = useState(scenario === "empty" ? [] : agents);
  const nextId = useRef(agents.length + 1);
  const [category, setCategory] = useState("全部");
  const [query, setQuery] = useState("");
  const [pinned, setPinned] = useState<number | null>(scenario === "empty" ? null : 1);
  const [editing, edit] = useState<Agent | null>(null);
  const [removing, remove] = useState<Agent | null>(null);
  const available = scenario === "normal" || scenario === "empty";
  const matches = items.filter(
    (item) =>
      (category === "全部" || category === item.category) &&
      [item.name, item.description, ...item.skills, ...item.knowledge].some((text) =>
        text.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  );
  const create = (
    <Button
      onClick={() =>
        edit({
          id: 0,
          avatar: 0,
          name: "",
          description: "",
          category: category === "全部" ? "创作" : category,
          skills: [],
          knowledge: [],
        })
      }
    >
      <Plus aria-hidden />
      新建智能体
    </Button>
  );

  function save(agent: Agent) {
    setItems(
      agent.id
        ? items.map((item) => (item.id === agent.id ? agent : item))
        : [{ ...agent, id: nextId.current++ }, ...items],
    );
    if (category !== "全部") setCategory(agent.category);
    if (scenario === "empty") recover();
    setQuery("");
    edit(null);
  }

  function card(agent: Agent) {
    const isDefault = pinned === agent.id;
    return (
      <Card
        key={agent.id}
        className="@container/agent relative gap-0 rounded-panel border-border p-group shadow-xs transition-colors hover:border-primary-border"
      >
        <Flex align="center" gap="sm" className="pe-7">
          <AgentPortrait index={agent.avatar} />
          <Stack gap="xs">
            <h3 className="text-body font-semibold wrap-anywhere">
              <button
                type="button"
                aria-label={"编辑" + agent.name}
                className="app-control-focus cursor-pointer text-start after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
                onClick={() => edit(agent)}
              >
                {agent.name}
              </button>
            </h3>
            <Flex align="center" gap="sm" wrap className="text-caption text-muted-foreground">
              {agent.category}
              {isDefault && (
                <span className="inline-flex items-center gap-1 text-primary">
                  <Pin aria-hidden className="size-icon-sm" />
                  默认
                </span>
              )}
            </Flex>
          </Stack>
        </Flex>
        <div className="absolute end-1.5 top-1.5 text-muted-foreground">
          <ActionMenu
            label={agent.name + "的更多操作"}
            actions={[
              { id: "edit", label: "编辑智能体", icon: <Pencil />, onSelect: () => edit(agent) },
              {
                id: "default",
                label: isDefault ? "取消默认" : "设为默认",
                icon: isDefault ? <PinOff /> : <Pin />,
                onSelect: () => setPinned(isDefault ? null : agent.id),
              },
              {
                id: "copy",
                label: "创建副本",
                icon: <Copy />,
                onSelect: () => edit({ ...agent, id: 0, name: agent.name.slice(0, 15) + " 副本" }),
              },
              { id: "delete", label: "删除智能体", icon: <Trash2 />, destructive: true, onSelect: () => remove(agent) },
            ]}
          />
        </div>
        <p className="mt-4 mb-5 text-label leading-relaxed text-pretty wrap-anywhere text-foreground/80">
          {agent.description || "尚未添加描述"}
        </p>
        <Flex align="center" gap="sm" wrap className="mt-auto text-caption text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Sparkles className="size-icon-sm" aria-hidden />
            {agent.skills.length} 项技能
          </span>
          <span className="inline-flex items-center gap-1">
            <BookOpen className="size-icon-sm" aria-hidden />
            {agent.knowledge.length} 个知识库
          </span>
          <ArrowUpRight aria-hidden className="ms-auto size-icon @max-[12rem]/agent:hidden" />
        </Flex>
      </Card>
    );
  }
  return (
    <Tabs className="h-full gap-0" value={category} onValueChange={setCategory}>
      <Page
        width="full"
        contentClassName="pt-group"
        header={
          <PageHeader
            title="智能体"
            variant="plain"
            actions={available && !!items.length && create}
            toolbar={
              available && (
                <BrowseFilters label="智能体" tabs={tabs} count={items.length} query={query} onSearch={setQuery} />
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
              label="智能体"
              count={matches.length}
              filtered={!!query.trim() || category !== "全部"}
              clear={() => {
                setQuery("");
                setCategory("全部");
              }}
              action={create}
            >
              <Grid columns={3} minColumnWidth="13.75rem" stretch={false} className="pb-1">
                {matches.map(card)}
              </Grid>
            </BrowseResults>
          </TabsContent>
        ))}
      </Page>
      {editing && <AgentEditor agent={editing} items={items} close={() => edit(null)} save={save} />}
      {removing && (
        <ConfirmDialog
          open
          title={"删除「" + removing.name + "」？"}
          description="保留已关联的技能和知识库。"
          confirmLabel="删除"
          destructive
          onCancel={() => remove(null)}
          onConfirm={() => {
            if (removing.id === pinned) setPinned(null);
            setItems(items.filter((agent) => agent.id !== removing.id));
            remove(null);
          }}
        />
      )}
    </Tabs>
  );
}
