import { useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import { Download, Eye, EyeOff, Loader2, Plus, Save, ServerCog, Zap } from "lucide-react";
import {
  getModelThinking,
  getModelCapabilities,
  getModelLimits,
  createRuntimeModelInput,
  type LlmProvider,
  type LlmProviderConfig,
  type ProviderModelConfig,
} from "@/agent-client/runtime-model";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "design-system/components/ui/alert-dialog";
import { Button } from "design-system/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "design-system/components/ui/dialog";
import { Input } from "design-system/components/ui/input";
import { Label } from "design-system/components/ui/label";
import { NativeSelect, NativeSelectOption } from "design-system/components/ui/native-select";
import { Switch } from "design-system/components/ui/switch";
import { saveLlmSettings } from "@/api/llm";
import { runAgentRuntimeChat } from "@/api/agent-runtime";
import {
  getProviderApiFormatOptions,
  getProviderOption,
  formatContextWindow,
  MODEL_OPERATION_OPTIONS,
} from "../options";
import {
  applyApiFormatDefaults,
  applyProviderDefaults,
  cloneProviderConfig,
  appendDiscoveredModels,
  createProviderConfig,
  duplicateProviderModel,
  moveProviderModel,
  normalizeLlmSettingsConfig,
  normalizeProvidersForSave,
  toLlmSettingsConfig,
  toProviderConfig,
  updateProviderIdentifier,
  validateLlmSettingsConfig,
} from "./utils";

import { ModelEditDialog } from "./model";
import { ModelActions } from "./model-actions";
import { DiscoverModelsDialog } from "./discover-models";
import { ProviderSelector } from "./provider-selector";
import { useModelDiscovery } from "./use-model-discovery";

type ProviderEditMode = "create" | "edit";

type ProviderEditDialogOpenOptions = { mode: "create" } | { mode: "edit"; provider: LlmProvider };

export type ProviderEditDialogHandle = {
  open: (options?: ProviderEditDialogOpenOptions) => void;
  confirmDelete: (provider: LlmProvider) => void;
};

type ProviderEditDialogProps = {
  bind: Ref<ProviderEditDialogHandle>;
  providers: LlmProvider[];
  onSaved?: () => void | Promise<void>;
};

export const ProviderEditDialog = ({ bind, providers, onSaved }: ProviderEditDialogProps) => {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<ProviderEditMode>("create");
  const [providerDraft, setProviderDraft] = useState<LlmProviderConfig | null>(null);
  const [modelEditor, setModelEditor] = useState<{ model?: ProviderModelConfig } | null>(null);
  const [isDiscoveryOpen, setIsDiscoveryOpen] = useState(false);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [connectionTest, setConnectionTest] = useState<{ status: "success" | "error"; message: string } | null>(null);
  const connectionTestRun = useRef(0);
  const modelFocusTarget = useRef<string | null>(null);
  const modelMoveFocusTarget = useRef<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isApiKeyVisible, setIsApiKeyVisible] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [error, setError] = useState("");
  const modelDiscovery = useModelDiscovery(open ? providerDraft : null);

  useLayoutEffect(() => {
    if (!modelMoveFocusTarget.current) return;
    document.getElementById(modelMoveFocusTarget.current)?.focus();
    modelMoveFocusTarget.current = null;
  }, [providerDraft]);

  const clearConnectionTest = () => {
    connectionTestRun.current += 1;
    setIsTestingConnection(false);
    setConnectionTest(null);
  };

  const resetTransientState = () => {
    setError("");
    setModelEditor(null);
    setIsDiscoveryOpen(false);
    clearConnectionTest();
    modelFocusTarget.current = null;
    modelMoveFocusTarget.current = null;
    setIsApiKeyVisible(false);
    setIsDeleteConfirmOpen(false);
  };

  const openCreateProvider = () => {
    setMode("create");
    setProviderDraft(createProviderConfig(providers.length === 0));
    resetTransientState();
    setOpen(true);
  };

  const openEditProvider = (provider: LlmProvider) => {
    const providerConfig = toProviderConfig(provider);

    setMode("edit");
    setProviderDraft(providerConfig ? cloneProviderConfig(providerConfig) : null);
    resetTransientState();
    setOpen(true);
  };

  const confirmDeleteProvider = (provider: LlmProvider) => {
    const providerConfig = toProviderConfig(provider);
    if (!providerConfig) return;

    setOpen(false);
    setMode("edit");
    setProviderDraft(cloneProviderConfig(providerConfig));
    resetTransientState();
    setIsDeleteConfirmOpen(true);
  };

  const closeDialog = () => {
    setOpen(false);
    setProviderDraft(null);
    resetTransientState();
  };

  useImperativeHandle(
    bind,
    () => ({
      open: (options = { mode: "create" }) => {
        if (options.mode === "edit") {
          openEditProvider(options.provider);
          return;
        }

        openCreateProvider();
      },
      confirmDelete: confirmDeleteProvider,
    }),
    [providers.length],
  );

  const selectedProviderOption = providerDraft ? getProviderOption(providerDraft.provider) : undefined;
  const selectedApiFormatOptions = providerDraft ? getProviderApiFormatOptions(providerDraft.provider) : [];

  const updateProviderDraft = (updater: (provider: LlmProviderConfig) => LlmProviderConfig) => {
    setProviderDraft((current) => (current ? updater(current) : current));
  };

  const testConnection = async () => {
    if (!providerDraft) return;

    const model = providerDraft.models.find(
      (item) => item.modelId.trim() && getModelCapabilities(providerDraft, item).available.operations.includes("chat"),
    );
    if (!model) {
      setConnectionTest({ status: "error", message: "请先添加一个可用于文字对话的模型，再测速" });
      return;
    }

    const run = ++connectionTestRun.current;
    const startedAt = performance.now();
    setIsTestingConnection(true);
    setConnectionTest(null);

    try {
      const result = await runAgentRuntimeChat({
        stream: false,
        runtimeModel: createRuntimeModelInput(providerDraft, model),
        messages: [{ role: "user", content: "请只回复 OK。" }],
      });
      if (run !== connectionTestRun.current) return;
      const responseText = result.text.trim();
      const wrappedError = /^模型(?:返回错误|请求失败)：([\s\S]*)$/u.exec(responseText);
      if (wrappedError) {
        throw new Error(wrappedError[1]?.trim() || "连接失败");
      }
      if (!responseText || responseText.startsWith("模型未返回可展示文本。")) {
        throw new Error(responseText || "模型没有返回内容");
      }
      setConnectionTest({
        status: "success",
        message: `${Math.round(performance.now() - startedAt)}ms`,
      });
    } catch (caught) {
      if (run === connectionTestRun.current) {
        const message = caught instanceof Error ? caught.message : String(caught);
        setConnectionTest({
          status: "error",
          message: /(?:timeout|timed?\s*out|超时)/iu.test(message) ? "超时" : "连接失败",
        });
      }
    } finally {
      if (run === connectionTestRun.current) {
        setIsTestingConnection(false);
      }
    }
  };

  const saveProviders = async (nextProviders: LlmProviderConfig[]) => {
    setIsSaving(true);
    setError("");

    try {
      const config = normalizeLlmSettingsConfig({ providers: nextProviders });
      const validationError = validateLlmSettingsConfig(config);
      if (validationError) {
        setError(validationError);
        return false;
      }
      await saveLlmSettings(config);
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const saveProvider = async () => {
    if (!providerDraft) return;

    const nextProvider = cloneProviderConfig(providerDraft);
    const providerConfigs = toLlmSettingsConfig({ providers }).providers;
    const nextProviders =
      mode === "create"
        ? [...providerConfigs, nextProvider]
        : providerConfigs.map((item) => (item.id === nextProvider.id ? nextProvider : item));
    const didSave = await saveProviders(normalizeProvidersForSave(nextProviders, nextProvider.id));

    if (didSave) {
      closeDialog();
      await onSaved?.();
    }
  };

  const deleteProvider = async () => {
    if (!providerDraft || mode !== "edit") return;

    const providerConfigs = toLlmSettingsConfig({ providers }).providers;
    const didSave = await saveProviders(
      normalizeProvidersForSave(providerConfigs.filter((item) => item.id !== providerDraft.id)),
    );

    if (didSave) {
      setIsDeleteConfirmOpen(false);
      closeDialog();
      await onSaved?.();
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (isSaving) return;

    if (!nextOpen) {
      closeDialog();
      return;
    }

    setOpen(true);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          aria-describedby={undefined}
          className="!flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden border-border/70 bg-popover p-0 shadow-[var(--shadow-floating)] sm:max-w-[960px] [&>[data-slot=dialog-close]]:top-2.5"
          onOpenAutoFocus={(event) => {
            if (!modelFocusTarget.current) return;
            const target = document.getElementById(modelFocusTarget.current);
            if (target) {
              event.preventDefault();
              target.focus();
            }
            modelFocusTarget.current = null;
          }}
        >
          <DialogHeader className="shrink-0 border-b border-border/70 bg-card/35 px-6 py-3 pr-14">
            <DialogTitle className="flex items-center gap-2.5 text-base leading-tight font-semibold">
              <span className="flex size-8 items-center justify-center rounded-lg bg-accent text-primary">
                <ServerCog className="size-4" />
              </span>
              <span>{mode === "create" ? "新增 Provider" : "编辑 Provider"}</span>
            </DialogTitle>
          </DialogHeader>

          {providerDraft && (
            <form
              className="flex min-h-0 flex-1 flex-col"
              onSubmit={(event) => {
                event.preventDefault();
                void saveProvider();
              }}
            >
              <div className="min-h-0 flex-1 overflow-y-auto">
                <section className="px-6 py-5" aria-labelledby="llm-connection-heading">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <h3 id="llm-connection-heading" className="shrink-0 text-sm font-semibold">
                      连接信息
                    </h3>
                    <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
                      {connectionTest && (
                        <p
                          role={connectionTest.status === "error" ? "alert" : "status"}
                          className={`min-w-0 break-words text-right text-xs ${connectionTest.status === "success" ? "text-success" : "text-destructive"}`}
                        >
                          {connectionTest.message}
                        </p>
                      )}
                      <Button
                        type="button"
                        variant="secondary"
                        className="h-7 gap-1 bg-primary/10 px-2 text-xs text-primary hover:bg-primary/15"
                        disabled={isTestingConnection || isSaving}
                        onClick={() => void testConnection()}
                      >
                        {isTestingConnection ? (
                          <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />
                        ) : (
                          <Zap className="size-3" />
                        )}
                        <span>{isTestingConnection ? "测速中…" : "测速"}</span>
                      </Button>
                    </div>
                  </div>

                  <div className="grid gap-x-4 gap-y-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="llm-provider-name">Provider 名称</Label>
                      <Input
                        id="llm-provider-name"
                        value={providerDraft.name}
                        placeholder={selectedProviderOption?.label ?? "Provider 名称"}
                        onChange={(event) => {
                          const value = event.currentTarget.value;
                          updateProviderDraft((current) => ({ ...current, name: value }));
                        }}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="llm-provider">供应商</Label>
                      <ProviderSelector
                        id="llm-provider"
                        value={providerDraft.provider}
                        onValueChange={(provider) => {
                          clearConnectionTest();
                          updateProviderDraft((current) => updateProviderIdentifier(current, provider));
                        }}
                        onPresetSelect={(provider) => {
                          clearConnectionTest();
                          updateProviderDraft((current) => applyProviderDefaults(current, provider));
                        }}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="llm-api-format">API Format</Label>
                      <NativeSelect
                        id="llm-api-format"
                        className="w-full"
                        value={providerDraft.apiFormat}
                        onChange={(event) => {
                          const value = selectedApiFormatOptions.find(
                            (apiFormat) => apiFormat.value === event.currentTarget.value,
                          )?.value;
                          if (value) {
                            clearConnectionTest();
                            updateProviderDraft((current) => applyApiFormatDefaults(current, value));
                          }
                        }}
                      >
                        {selectedApiFormatOptions.map((apiFormat) => (
                          <NativeSelectOption key={apiFormat.value} value={apiFormat.value}>
                            {apiFormat.label}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="llm-api-key">API Key</Label>
                      <div className="relative">
                        <Input
                          id="llm-api-key"
                          className="pr-10"
                          type={isApiKeyVisible ? "text" : "password"}
                          value={providerDraft.apiKey}
                          onChange={(event) => {
                            const value = event.currentTarget.value;
                            clearConnectionTest();
                            updateProviderDraft((current) => ({ ...current, apiKey: value }));
                          }}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="absolute top-1/2 right-1 -translate-y-1/2"
                          aria-label={isApiKeyVisible ? "隐藏 API Key" : "显示 API Key"}
                          title={isApiKeyVisible ? "隐藏 API Key" : "显示 API Key"}
                          onClick={() => setIsApiKeyVisible((visible) => !visible)}
                        >
                          {isApiKeyVisible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="llm-api-endpoint">API Endpoint</Label>
                      <Input
                        id="llm-api-endpoint"
                        value={providerDraft.apiEndpoint}
                        onChange={(event) => {
                          const value = event.currentTarget.value;
                          clearConnectionTest();
                          updateProviderDraft((current) => ({ ...current, apiEndpoint: value }));
                        }}
                        placeholder={
                          selectedProviderOption ? "自动匹配供应商和 API Format" : "填写自定义服务的 API 地址"
                        }
                      />
                    </div>
                  </div>
                </section>

                <section className="border-t border-border/70 px-6 py-5" aria-labelledby="llm-models-heading">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                    <h3 id="llm-models-heading" className="flex items-center gap-2 text-sm font-semibold">
                      可用模型{" "}
                      <span className="text-xs font-normal text-muted-foreground">{providerDraft.models.length}</span>
                    </h3>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        id="llm-discover-models"
                        type="button"
                        variant="outline"
                        className="h-9 gap-1.5 bg-transparent px-3 shadow-none"
                        onClick={(event) => {
                          modelFocusTarget.current = event.currentTarget.id;
                          modelDiscovery.load(true);
                          setIsDiscoveryOpen(true);
                        }}
                      >
                        <Download className="size-4" />
                        <span>获取模型</span>
                      </Button>
                      <Button
                        id="llm-add-model"
                        type="button"
                        variant="secondary"
                        className="h-9 gap-1.5 bg-primary/10 px-3 text-primary hover:bg-primary/15"
                        onClick={(event) => {
                          modelFocusTarget.current = event.currentTarget.id;
                          modelDiscovery.load();
                          setModelEditor({});
                        }}
                      >
                        <Plus className="size-4" />
                        <span>新增模型</span>
                      </Button>
                    </div>
                  </div>

                  <div className="overflow-hidden rounded-lg border border-border/70">
                    <table className="w-full table-fixed text-left text-sm" aria-labelledby="llm-models-heading">
                      <thead className="border-b border-border/70 bg-muted/30 text-xs text-muted-foreground">
                        <tr>
                          <th scope="col" className="px-3 py-2.5 font-normal md:w-[24%]">
                            模型
                          </th>
                          <th scope="col" className="hidden px-3 py-2.5 font-normal md:table-cell">
                            用途与输入
                          </th>
                          <th scope="col" className="hidden w-20 px-3 py-2.5 font-normal sm:table-cell lg:w-24">
                            上下文
                          </th>
                          <th scope="col" className="hidden px-3 py-2.5 font-normal sm:table-cell sm:w-28">
                            思考等级
                          </th>
                          <th scope="col" className="w-44 px-2 py-2.5 font-normal sm:px-3">
                            <span className="pl-[7px]">操作</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {providerDraft.models.map((model, index) => {
                          const thinking = getModelThinking(providerDraft, model);
                          const defaultLevel = thinking?.levels.find((level) => level.value === thinking.defaultLevel);
                          const capabilities = getModelCapabilities(providerDraft, model);
                          const capabilityContent = (
                            <div className="flex flex-wrap gap-x-2 gap-y-1 text-[11px] leading-5 text-muted-foreground">
                              {MODEL_OPERATION_OPTIONS.filter((option) =>
                                capabilities.declared.operations.includes(option.value),
                              ).map((option) => (
                                <span key={option.value}>
                                  {option.label}
                                  {capabilities.available.operations.includes(option.value)
                                    ? ""
                                    : ["image-generation", "image-editing", "video-generation", "speech"].includes(
                                          option.value,
                                        ) &&
                                        model.configuration?.purposes.some(
                                          (purpose) => purpose.type === option.value && purpose.adapter === "http-json",
                                        )
                                      ? "（工具调用）"
                                      : "（待接入）"}
                                </span>
                              ))}
                              {capabilities.declared.input.includes("image") && (
                                <span>
                                  图片输入{capabilities.available.input.includes("image") ? "" : "（待接入）"}
                                </span>
                              )}
                              {capabilities.declared.input.includes("audio") && <span>音频输入（待接入）</span>}
                              {capabilities.declared.input.includes("video") && <span>视频输入（待接入）</span>}
                              {capabilities.source === "custom" && <span className="text-primary">自定义能力</span>}
                            </div>
                          );
                          return (
                            <tr key={model.id} className="transition-colors hover:bg-muted/20">
                              <td className="px-3 py-3">
                                <p className="truncate font-medium" title={model.modelName || model.modelId}>
                                  {model.modelName || model.modelId || "未命名模型"}
                                </p>
                                <p
                                  className="mt-1 truncate font-mono text-[11px] text-muted-foreground"
                                  title={model.modelId}
                                >
                                  {model.modelId || "待设置模型 ID"}
                                </p>
                                <div className="mt-1.5 md:hidden">{capabilityContent}</div>
                              </td>
                              <td className="hidden px-3 py-3 md:table-cell">{capabilityContent}</td>
                              <td className="hidden px-3 py-3 text-xs text-muted-foreground sm:table-cell">
                                {capabilities.available.operations.includes("chat")
                                  ? formatContextWindow(getModelLimits(providerDraft, model).contextWindow)
                                  : "—"}
                              </td>
                              <td className="hidden px-3 py-3 text-xs sm:table-cell">
                                {thinking?.levels.length ? (
                                  <>
                                    <p
                                      className="truncate"
                                      title={
                                        defaultLevel
                                          ? `默认 ${defaultLevel.label || defaultLevel.value}`
                                          : "不指定默认等级"
                                      }
                                    >
                                      {defaultLevel ? `默认 ${defaultLevel.label || defaultLevel.value}` : "默认不指定"}
                                    </p>
                                    <p className="mt-1 text-[11px] text-muted-foreground">
                                      {thinking.levels.length} 个等级
                                    </p>
                                  </>
                                ) : (
                                  <span className="text-muted-foreground">
                                    {capabilities.available.operations.includes("chat")
                                      ? capabilities.declared.reasoning
                                        ? "服务默认"
                                        : "不支持"
                                      : "—"}
                                  </span>
                                )}
                              </td>
                              <td className="px-2 py-3 sm:px-3">
                                <ModelActions
                                  model={model}
                                  index={index}
                                  count={providerDraft.models.length}
                                  disabled={isSaving}
                                  onEdit={() => {
                                    modelFocusTarget.current = `llm-model-${model.id}`;
                                    modelDiscovery.load();
                                    setModelEditor({ model });
                                  }}
                                  onDuplicate={() =>
                                    updateProviderDraft((current) => duplicateProviderModel(current, model.id))
                                  }
                                  onMove={(direction) => {
                                    const target = index + direction;
                                    let action = direction === -1 ? "up" : "down";
                                    if (target === 0) action = "down";
                                    else if (target === providerDraft.models.length - 1) action = "up";
                                    modelMoveFocusTarget.current = `llm-model-${model.id}-${action}`;
                                    updateProviderDraft((current) => moveProviderModel(current, model.id, direction));
                                  }}
                                  onDelete={() => {
                                    modelFocusTarget.current = providerDraft.models[index + 1]
                                      ? `llm-model-${providerDraft.models[index + 1].id}`
                                      : providerDraft.models[index - 1]
                                        ? `llm-model-${providerDraft.models[index - 1].id}`
                                        : "llm-add-model";
                                    updateProviderDraft((current) => ({
                                      ...current,
                                      models: current.models.filter((item) => item.id !== model.id),
                                    }));
                                  }}
                                  onDeleteCloseAutoFocus={(event) => {
                                    if (!modelFocusTarget.current) return;
                                    event.preventDefault();
                                    document.getElementById(modelFocusTarget.current)?.focus();
                                    modelFocusTarget.current = null;
                                  }}
                                />
                              </td>
                            </tr>
                          );
                        })}
                        {providerDraft.models.length === 0 && (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-xs text-muted-foreground">
                              暂无模型，点击“新增模型”或“获取模型”添加。
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>

              <div className="shrink-0 border-t border-border/70 bg-card/35 px-6 py-4">
                {error && (
                  <p role="alert" className="mb-3 break-words text-xs text-destructive">
                    {error}
                  </p>
                )}
                <DialogFooter className="flex-col sm:items-center sm:justify-between">
                  <div className="flex min-h-8 items-center gap-2.5">
                    <Switch
                      id="llm-default-provider"
                      checked={providerDraft.isDefault}
                      disabled={isSaving}
                      onCheckedChange={(checked) => {
                        if (!checked) return;
                        updateProviderDraft((current) => ({ ...current, isDefault: true }));
                      }}
                    />
                    <Label
                      htmlFor="llm-default-provider"
                      className="cursor-pointer text-xs font-normal text-muted-foreground"
                    >
                      设为默认 Provider
                    </Label>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={isSaving}>
                      取消
                    </Button>
                    <Button type="submit" disabled={isSaving}>
                      {isSaving ? (
                        <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                      ) : (
                        <Save className="size-4" />
                      )}
                      <span>{isSaving ? "正在保存" : "保存配置"}</span>
                    </Button>
                  </div>
                </DialogFooter>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {open && providerDraft && isDiscoveryOpen && (
        <DiscoverModelsDialog
          provider={providerDraft}
          discovery={modelDiscovery}
          onReload={() => modelDiscovery.load(true)}
          onClose={() => setIsDiscoveryOpen(false)}
          onConfirm={(models) => {
            updateProviderDraft((current) => appendDiscoveredModels(current, models));
            setIsDiscoveryOpen(false);
          }}
        />
      )}

      {open && providerDraft && modelEditor && (
        <ModelEditDialog
          provider={providerDraft}
          model={modelEditor.model}
          discovery={modelDiscovery}
          onReloadModels={() => modelDiscovery.load(true)}
          onClose={() => setModelEditor(null)}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (modelFocusTarget.current) document.getElementById(modelFocusTarget.current)?.focus();
            modelFocusTarget.current = null;
          }}
          onConfirm={(model) => {
            modelFocusTarget.current = `llm-model-${model.id}`;
            updateProviderDraft((current) => ({
              ...current,
              models: modelEditor.model
                ? current.models.map((item) => (item.id === model.id ? model : item))
                : [...current.models, model],
            }));
            setModelEditor(null);
          }}
        />
      )}

      <AlertDialog open={isDeleteConfirmOpen} onOpenChange={setIsDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除“{providerDraft?.name || "这个 Provider"}”？</AlertDialogTitle>
            <AlertDialogDescription>
              删除后，此 Provider 下的模型将不再出现在对话、角色和应用中。此操作无法撤销。
            </AlertDialogDescription>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSaving}>取消</AlertDialogCancel>
            <Button variant="destructive" disabled={isSaving} onClick={() => void deleteProvider()}>
              {isSaving && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />}
              确认删除
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
