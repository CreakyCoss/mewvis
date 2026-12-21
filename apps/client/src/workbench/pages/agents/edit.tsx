import { useImperativeHandle, useState, type Ref } from "react";
import { Ellipsis, Loader2, X } from "lucide-react";
import { deleteAgent, saveAgent } from "@/api/agents";
import { normalizeAgentAvatarId } from "@/assets/avatars";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "design-system/components/ui/alert-dialog";
import { Button } from "design-system/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "design-system/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "design-system/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "design-system/components/ui/tabs";
import { AgentBasicFields } from "./basic-fields";
import { AgentCapabilityBinding } from "./capability-binding";
import { AgentKnowledgeBinding } from "./knowledge-binding";
import { useAgentKnowledgeDirectory } from "./use-knowledge-directory";
import { createAgentDraft } from "./draft";
import type { AgentDefinition, AgentTemplate, SaveAgentInput } from "./types";
import "./editor.css";

type OpenOptions = { mode: "create" } | { mode: "edit"; agent: AgentDefinition };
export type AgentEditDialogHandle = { open(options?: OpenOptions): void };
const lines = (value: string[]) => [...new Set(value.map((line) => line.trim()).filter(Boolean))];

export function AgentEditDialog({
  bind,
  categories,
  templates,
  onSaved,
}: {
  bind: Ref<AgentEditDialogHandle>;
  categories: string[];
  templates: AgentTemplate[];
  onSaved?: () => void | Promise<void>;
}) {
  const [draft, setDraft] = useState<SaveAgentInput | null>(null);
  const [tab, setTab] = useState("basic");
  const [query, setQuery] = useState("");
  const knowledge = useAgentKnowledgeDirectory(!!draft);
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<"reset" | "delete" | null>(null);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const template = templates.find((item) => item.id === templateId);

  const changeTab = (value: string) => {
    setTab(value);
    setExpanded(false);
    setNotice("");
  };
  const loadDraft = (configuration?: AgentDefinition | AgentTemplate, id?: string) => {
    const next = createAgentDraft(configuration);
    setDraft({ ...next, avatar: normalizeAgentAvatarId(next.avatar), id: id ?? null });
    setError("");
    setQuery("");
    setConfirm(null);
    changeTab("basic");
  };
  useImperativeHandle(bind, () => ({
    open(options = { mode: "create" }) {
      const agent = options.mode === "edit" ? options.agent : undefined;
      setTemplateId(agent?.templateId ?? null);
      loadDraft(agent, agent?.id);
    },
  }));
  const patch = (value: Partial<SaveAgentInput>) => {
    setError("");
    setNotice("");
    setDraft((current) => (current ? { ...current, ...value } : null));
  };
  const finish = async (operation: () => Promise<unknown>) => {
    setSaving(true);
    setError("");
    try {
      await operation();
      setDraft(null);
      await onSaved?.();
    } catch (caught) {
      setError(String(caught));
    } finally {
      setSaving(false);
      setConfirm(null);
    }
  };
  const submit = () => {
    if (!draft || saving || confirm) return;
    const missing = (["name", "category", "instructions"] as const).find((key) => !draft[key].trim());
    if (missing) {
      changeTab("basic");
      setError({ name: "请填写名称", category: "请选择分类", instructions: "请填写工作指令" }[missing]);
      requestAnimationFrame(() => document.getElementById("agent-" + missing)?.focus());
      return;
    }
    void finish(() =>
      saveAgent({
        ...draft,
        useCases: lines(draft.useCases),
        starterPrompts: lines(draft.starterPrompts),
        name: draft.name.trim(),
        instructions: draft.instructions.trim(),
        summary: draft.summary.trim(),
      }),
    );
  };

  const status =
    tab === "basic" ? (
      <>
        <span className="text-destructive">*</span> 必填项
      </>
    ) : tab === "knowledge" ? (
      knowledge &&
      "已选 " +
        knowledge.options.filter(({ value }) => draft?.knowledgeCollectionIds.includes(value)).length +
        " 个知识库"
    ) : (
      draft?.skillKeys.length +
      " 项技能 · " +
      (draft?.toolNames.length ? draft.toolNames.length + " 个工具" : "沿用聊天工具")
    );

  return (
    <>
      <Dialog
        open={!!draft}
        onOpenChange={(open) => {
          if (!open && !saving) setDraft(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="agent-editor !flex max-h-[calc(100dvh-24px)] max-w-[calc(100%-24px)] flex-col gap-0 overflow-hidden rounded-[19px] p-0 sm:top-[max(12px,50dvh-361px)] sm:max-h-[min(100dvh-24px,50dvh+349px)] sm:max-w-[672px] sm:translate-y-0"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            document.getElementById("agent-name")?.focus();
          }}
          onEscapeKeyDown={(event) => {
            if (expanded) {
              event.preventDefault();
              setExpanded(false);
            } else if (tab === "knowledge" && query) {
              event.preventDefault();
              setQuery("");
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit();
            }
          }}
        >
          <header className="flex shrink-0 items-center gap-1 pt-[15px] pr-[calc(var(--editor-gutter)-8px)] pl-[var(--editor-gutter)]">
            <DialogTitle className="shrink-0 text-[18px] font-semibold">
              {draft?.id ? "编辑智能体" : "新建智能体"}
            </DialogTitle>
            <DialogDescription className="mx-2.5 flex-1 truncate border-l border-input pl-[13px] text-[12.5px]/4">
              {draft?.name || "未命名智能体"}
            </DialogDescription>
            {draft?.id && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="更多操作"
                    disabled={saving}
                    className="text-muted-foreground"
                  >
                    <Ellipsis className="size-[18px]" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-36">
                  {template && <DropdownMenuItem onSelect={() => setConfirm("reset")}>重置为模板</DropdownMenuItem>}
                  <DropdownMenuItem variant="destructive" onSelect={() => setConfirm("delete")}>
                    删除智能体
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <DialogClose asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={saving}
                aria-label="关闭"
                className="text-muted-foreground"
              >
                <X className="size-[19px]" />
              </Button>
            </DialogClose>
          </header>
          {draft && (
            <form
              className="flex min-h-0 flex-col"
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              <Tabs value={tab} onValueChange={changeTab} className="min-h-0 gap-0" inert={saving}>
                <TabsList variant="line" className="w-full shrink-0 justify-start" aria-label="智能体设置">
                  <TabsTrigger value="basic">基本信息</TabsTrigger>
                  <TabsTrigger value="knowledge">知识库</TabsTrigger>
                  <TabsTrigger value="abilities">技能与工具</TabsTrigger>
                </TabsList>
                <TabsContent value="basic" className="h-[584px]">
                  <AgentBasicFields
                    draft={draft}
                    patch={patch}
                    categories={categories}
                    expanded={expanded}
                    setExpanded={setExpanded}
                    invalid={Boolean(error)}
                  />
                </TabsContent>
                <TabsContent
                  value="knowledge"
                  className="agent-knowledge-panel h-[596px] data-active:flex data-active:flex-col sm:h-[384px]"
                >
                  {knowledge ? (
                    <AgentKnowledgeBinding
                      {...knowledge}
                      values={draft.knowledgeCollectionIds}
                      onChange={(knowledgeCollectionIds) => patch({ knowledgeCollectionIds })}
                      query={query}
                      onQueryChange={setQuery}
                    />
                  ) : (
                    <p role="status" className="text-xs text-muted-foreground">
                      正在加载知识库…
                    </p>
                  )}
                </TabsContent>
                <TabsContent
                  value="abilities"
                  forceMount
                  hidden={tab !== "abilities"}
                  className="max-h-[584px] sm:max-h-[522px]"
                >
                  <AgentCapabilityBinding draft={draft} patch={patch} />
                </TabsContent>
              </Tabs>
              <footer className="flex shrink-0 items-center gap-2.5 border-t px-[var(--editor-gutter)] py-[13px]">
                <div
                  role={error ? "alert" : "status"}
                  className={
                    "mr-auto max-h-16 overflow-y-auto text-[12.5px] break-all " +
                    (error ? "text-destructive" : "text-muted-foreground")
                  }
                >
                  {error || notice || status}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="w-[70px] rounded-[9px]"
                  disabled={saving}
                  onClick={() => setDraft(null)}
                >
                  取消
                </Button>
                <Button type="submit" className="w-[68px] rounded-[9px]" disabled={saving} aria-label="保存智能体">
                  {saving ? <Loader2 className="size-4 animate-spin" /> : "保存"}
                </Button>
              </footer>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={!!confirm}
        onOpenChange={(open) => {
          if (!open && !saving) setConfirm(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === "reset" ? "重置为模板？" : "删除 " + draft?.name + "？"}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "reset" ? "将用模板替换当前设置。保存后生效。" : "删除后将无法在聊天中选择或引用。"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={saving}
              onClick={(event) => {
                event.preventDefault();
                const id = draft?.id;
                if (!id) return;
                if (confirm === "delete") void finish(() => deleteAgent(id));
                else if (template) {
                  loadDraft(template, id);
                  setNotice("已恢复模板，保存后生效");
                }
              }}
            >
              {confirm === "reset" ? "重置" : "删除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
