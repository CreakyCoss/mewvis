import { useState } from "react";
import { Bot, Brain, ChevronDown, Orbit, Wrench } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "design-system/components/ui/dropdown-menu";
import { Switch } from "design-system/components/ui/switch";
import type { useChatControls } from "../../provider";
import { AgentOptionContent } from "../agent-option";
import { CapabilitySubmenus } from "./capability";
import { ChatKnowledgeMenu } from "./knowledge";

type ModelMenuProps = {
  controls: ReturnType<typeof useChatControls>;
  disabled: boolean;
  selectionDisabled: boolean;
  referencedAgentId?: string;
};

export const ModelMenu = ({ disabled, selectionDisabled, controls, referencedAgentId }: ModelMenuProps) => {
  const [knowledgeOpen, setKnowledgeOpen] = useState(false);
  const resourceStore = controls;
  const models = resourceStore.resources.models ?? [];
  const agents = resourceStore.resources.agents ?? [];
  const selectedModel = models.find((model) => model.value === resourceStore.options.selectedModelId) ?? null;
  const selectedAgent = agents.find((agent) => agent.value === resourceStore.options.selectedAgentId) ?? null;
  const selectedModelLabel = selectedModel?.selectedLabel ?? "选择模型";
  const thinking = selectedModel?.thinking;
  const thinkingLevel = resourceStore.options.thinkingLevel ?? "";
  const thinkingLabel =
    thinking?.levels.find((option) => option.value === thinkingLevel)?.label ?? (thinkingLevel || "不指定");
  const selectedAgentLabel = selectedAgent?.label ?? "不使用智能体";
  const displayAgent = agents.find((agent) => agent.value === referencedAgentId) ?? selectedAgent;
  const menuLabel = displayAgent ? `${displayAgent.label} · ${selectedModelLabel}` : selectedModelLabel;
  const processLabel = [
    resourceStore.options.showThinkingProcess ? "思考" : "",
    resourceStore.options.showToolCallProcess ? "工具" : "",
  ]
    .filter(Boolean)
    .join("/");

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (!open) setKnowledgeOpen(false);
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          className="h-9 min-w-0 max-w-[18rem] cursor-pointer px-2 text-xs"
          title={`模型：${selectedModel?.description || selectedModelLabel}；智能体：${displayAgent?.label ?? selectedAgentLabel}${referencedAgentId ? "（仅本次请求）" : ""}`}
        >
          <span className="min-w-0 truncate">{menuLabel}</span>
          <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      {knowledgeOpen ? (
        <ChatKnowledgeMenu controls={controls} onBack={() => setKnowledgeOpen(false)} />
      ) : (
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>对话设置</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger
              disabled={selectionDisabled}
              title={selectedModel?.description || selectedModelLabel}
            >
              <Orbit className="size-3.5" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">模型</span>
              <span className="max-w-32 truncate text-xs text-muted-foreground">{selectedModelLabel}</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-64">
              {models.length === 0 ? (
                <DropdownMenuItem disabled>未配置 LLM</DropdownMenuItem>
              ) : (
                <DropdownMenuRadioGroup
                  value={selectedModel?.value ?? ""}
                  onValueChange={(selectedModelId) => resourceStore.updateOptions({ selectedModelId })}
                >
                  {models.map((model) => (
                    <DropdownMenuRadioItem key={model.value} value={model.value} title={model.description}>
                      <span className="truncate">{model.label}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              )}
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          {Boolean(thinking?.levels.length) && thinking && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger disabled={selectionDisabled}>
                <Brain className="size-3.5" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">思考等级</span>
                <span className="text-xs text-muted-foreground">{thinkingLabel}</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-40">
                <DropdownMenuRadioGroup
                  value={thinkingLevel}
                  onValueChange={(value) => resourceStore.updateOptions({ thinkingLevel: value || null })}
                >
                  <DropdownMenuRadioItem value="">不指定</DropdownMenuRadioItem>
                  {thinking.levels.map((option) => (
                    <DropdownMenuRadioItem key={option.value} value={option.value}>
                      {option.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}

          <DropdownMenuSub>
            <DropdownMenuSubTrigger
              disabled={selectionDisabled}
              title={selectedAgent?.description || selectedAgentLabel}
            >
              <Bot className="size-3.5" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">智能体</span>
              <span className="max-w-32 truncate text-xs text-muted-foreground">{selectedAgentLabel}</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="max-h-96 w-80 max-w-[calc(100vw-2rem)] overflow-y-auto">
              <DropdownMenuRadioGroup
                value={selectedAgent?.value ?? ""}
                onValueChange={(selectedAgentId) => resourceStore.updateOptions({ selectedAgentId })}
              >
                <DropdownMenuRadioItem value="" className="pr-2.5 data-[state=checked]:pr-8">
                  不使用智能体
                </DropdownMenuRadioItem>
                {agents.length === 0 ? (
                  <DropdownMenuItem disabled>暂无智能体</DropdownMenuItem>
                ) : (
                  agents.map((agent) => (
                    <DropdownMenuRadioItem
                      key={agent.value}
                      value={agent.value}
                      title={agent.description}
                      textValue={agent.label}
                      className="py-2 pr-2.5 data-[state=checked]:pr-8"
                    >
                      <AgentOptionContent
                        label={agent.label}
                        category={agent.category}
                        description={agent.description}
                      />
                    </DropdownMenuRadioItem>
                  ))
                )}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          <CapabilitySubmenus
            onOpenKnowledge={() => setKnowledgeOpen(true)}
            controls={controls}
            disabled={selectionDisabled}
          />

          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Wrench className="size-3.5" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">过程</span>
              <span className="max-w-28 truncate text-xs text-muted-foreground">{processLabel || "无"}</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-52">
              <DropdownMenuItem
                className="flex items-center justify-between gap-3 py-2"
                onSelect={(event) => {
                  event.preventDefault();
                  resourceStore.updateOptions({
                    showThinkingProcess: !resourceStore.options.showThinkingProcess,
                  });
                }}
              >
                <span className="min-w-0 flex-1">思考过程</span>
                <Switch
                  size="sm"
                  checked={resourceStore.options.showThinkingProcess}
                  aria-label="思考过程"
                  onClick={(event) => event.stopPropagation()}
                  onCheckedChange={(showThinkingProcess) => resourceStore.updateOptions({ showThinkingProcess })}
                />
              </DropdownMenuItem>
              <DropdownMenuItem
                className="flex items-center justify-between gap-3 py-2"
                onSelect={(event) => {
                  event.preventDefault();
                  resourceStore.updateOptions({
                    showToolCallProcess: !resourceStore.options.showToolCallProcess,
                  });
                }}
              >
                <span className="min-w-0 flex-1">工具调用过程</span>
                <Switch
                  size="sm"
                  checked={resourceStore.options.showToolCallProcess}
                  aria-label="工具调用过程"
                  onClick={(event) => event.stopPropagation()}
                  onCheckedChange={(showToolCallProcess) => resourceStore.updateOptions({ showToolCallProcess })}
                />
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      )}
    </DropdownMenu>
  );
};
