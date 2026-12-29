import { useState } from "react";
import { Box, KeyRound, Layers, MessageSquare, Pencil, Plus, Trash2 } from "lucide-react";
import { ActionMenu } from "design-system/components/action-menu";
import { DataList } from "design-system/components/collection/selection-list";
import { ConfirmDialog } from "design-system/components/confirm-dialog";
import { FormFields } from "design-system/components/form";
import { Flex } from "design-system/components/layout/flex";
import { Page } from "design-system/components/layout/page-layout";
import { Section } from "design-system/components/layout/section";
import { Detail, Master, SplitView } from "design-system/components/layout/split-view";
import { PageHeader } from "design-system/components/page-header";
import { Button } from "design-system/components/ui/button";
import { Empty } from "design-system/components/ui/empty";
import { Input } from "design-system/components/ui/input";
import { Switch } from "design-system/components/ui/switch";
import type { ScenarioProps } from "./catalog";
import { ModelDialog, ConnectionDialog, type ConnectionEditor } from "./ModelDialogs";
import { providers, sameProvider, validEndpoint, type Model, type Provider } from "./providers";
import { useDraftGuard, type LeaveGuard } from "./useDraftGuard";

function ProviderMark({ index }: { index: number }) {
  const art = [
    <g key="openai" stroke="currentColor" fill="none" strokeWidth="2.1" strokeLinejoin="round">
      {Array.from({ length: 6 }, (_, turn) => (
        <path
          key={turn}
          transform={"rotate(" + turn * 60 + " 16 16)"}
          d="M9.8 7.4a7.4 7.4 0 0 1 13.9 1.3l-7.7 4.5v8.6"
        />
      ))}
    </g>,
    <g key="deepseek" fill="#3977eb">
      <path d="M2 10q4-3 10 1t8 6q2-1 2-5-3-4-2-6 4 1 6 4 3-1 5 0-1 3-5 5-1 7-6 9t-12 0q4 0 6-1-4-1-8-6-3-4-5-4Z" />
      <path fill="white" d="M7 13q6 2 11 8-6 0-11-8Z" />
      <circle cx="6" cy="11.5" r="1" fill="white" />
    </g>,
    <g key="anthropic" fill="#d87952">
      {Array.from({ length: 13 }, (_, turn) => (
        <path key={turn} transform={"rotate(" + (turn * 360) / 13 + " 16 16)"} d="M14 17 15 2l3-1-.5 16Z" />
      ))}
    </g>,
    <path key="gemini" className="fill-chart-1" d="M16 0Q18 14 32 16 18 18 16 32 14 18 0 16 14 14 16 0Z" />,
    <g key="ollama" stroke="currentColor" strokeWidth="1.9" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 13Q6 2 9 2q3 0 5 8l2-1 2 1q2-8 5-8t0 11q4 4 2 10l2 5-4-1q-7 5-14 0l-4 1 2-5q-2-7 2-10Z" />
      <ellipse cx="16" cy="22" rx="5" ry="4" />
      <path d="M11 17v1m10-1v1m-6 3h2m-1 0v2" />
    </g>,
  ][index];
  return art ? (
    <svg aria-hidden viewBox="0 0 32 32" className="size-6 shrink-0 text-foreground">
      {art}
    </svg>
  ) : (
    <Box aria-hidden className="size-6 shrink-0 text-primary" />
  );
}

export function Models({ scenario, recover, guard }: ScenarioProps & { guard: LeaveGuard }) {
  const [items, setItems] = useState(providers);
  const [index, setIndex] = useState(0);
  const [pane, setPane] = useState<"master" | "detail">("master");
  const [draft, setDraft] = useState(providers[0]!);
  const [connection, setConnection] = useState<ConnectionEditor | null>(null);
  const [editing, edit] = useState<Model | "new" | null>(null);
  const [removing, remove] = useState<Model | null>(null);
  const [failed, setFailed] = useState(false);
  const current = items[index]!;
  const dirty = !sameProvider(current, draft);
  const invalid = !validEndpoint(draft.endpoint);
  const { discard, requestLeave } = useDraftGuard(dirty, false, reset, guard);
  function reset() {
    setDraft(current);
    setFailed(false);
  }
  function open(next: number, item: Provider) {
    setIndex(next);
    setDraft(item);
    setFailed(false);
    setPane("detail");
  }
  function update(patch: Partial<Provider>) {
    setDraft({ ...draft, ...patch });
    setPane("detail");
    setFailed(false);
  }
  function save() {
    if (scenario === "failSave") {
      recover();
      setFailed(true);
      return;
    }
    const next = { ...draft, endpoint: draft.endpoint.trim() };
    setItems(items.map((item, i) => (i === index ? next : item)));
    setDraft(next);
    setFailed(false);
  }
  const actions = dirty ? (
    <>
      <Button variant="ghost" onClick={reset}>
        取消
      </Button>
      <Button disabled={invalid} onClick={save}>
        {failed ? "重试" : "保存更改"}
      </Button>
    </>
  ) : (
    <Button onClick={() => setConnection("添加服务商")}>
      <Plus aria-hidden />
      添加服务商
    </Button>
  );

  return (
    <Page width="full" scroll="child" header={<PageHeader variant="plain" title="模型设置" actions={actions} />}>
      <SplitView
        size="compact"
        activePane={pane}
        onBack={() => requestLeave(() => setPane("master"))}
        backLabel="全部服务商"
      >
        <Master label="服务商" className="@min-[32rem]/split:pe-3">
          <h3 className="mb-2 px-2.5 pt-1 text-caption font-medium text-muted-foreground">服务商</h3>
          {items.map((item, i) => {
            const active = index === i;
            const value = active ? draft : item;
            return (
              <button
                type="button"
                key={i}
                aria-current={active || undefined}
                aria-label={value.name}
                className="app-control-focus mb-1 flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-control px-2 py-2 text-left text-label text-foreground/80 hover:bg-muted aria-current:bg-primary-subtle aria-current:text-accent-foreground"
                onClick={() => (active ? setPane("detail") : requestLeave(() => open(i, item)))}
              >
                <ProviderMark index={i} />
                <span className="min-w-0 flex-1 break-words font-medium">{value.name}</span>
                <span className="shrink-0 text-caption tabular-nums opacity-80">{value.models.length}</span>
              </button>
            );
          })}
        </Master>
        <Detail label="服务商详情" className="@min-[32rem]/split:ps-inset">
          <div key={index} className="min-w-0 px-1 pb-4">
            <FormFields onSubmit={save} submitDisabled={!dirty || invalid} onActivate={() => setPane("detail")}>
              <Flex align="center" gap="sm" wrap justify="between">
                <Flex align="center" gap="sm">
                  <ProviderMark index={index} />
                  <h3 className="min-w-0 text-title font-semibold wrap-anywhere">{draft.name}</h3>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="修改服务商名称"
                    className="shrink-0 text-muted-foreground"
                    onClick={() => setConnection("修改服务商名称")}
                  >
                    <Pencil aria-hidden />
                  </Button>
                </Flex>
                <label className="ms-auto flex min-h-11 items-center gap-2.5 pe-2 text-caption text-muted-foreground">
                  启用
                  <Switch
                    aria-label={"启用" + draft.name}
                    checked={draft.enabled}
                    onCheckedChange={(enabled) => update({ enabled })}
                  />
                </label>
              </Flex>
              {failed && (
                <p role="alert" className="text-label text-destructive">
                  保存失败，已保留修改。
                </p>
              )}
              <label className="grid gap-1.5">
                接口地址
                <Input
                  type="url"
                  spellCheck={false}
                  autoComplete="off"
                  required
                  aria-invalid={invalid}
                  value={draft.endpoint}
                  onChange={(e) => update({ endpoint: e.target.value })}
                />
                {invalid && (
                  <span role="alert" className="text-caption text-destructive">
                    请输入有效的 HTTP 或 HTTPS 地址
                  </span>
                )}
              </label>
              <div className="grid gap-1.5">
                <span>API 密钥</span>
                <Flex gap="sm" align="center">
                  <div className="flex min-h-control min-w-0 flex-1 items-center gap-2 rounded-control bg-muted px-3 py-1 text-muted-foreground">
                    <KeyRound className="size-icon shrink-0" aria-hidden />
                    {draft.credential}
                  </div>
                  <Button variant="outline" aria-label="更换 API 密钥" onClick={() => setConnection("更换凭据")}>
                    更换
                  </Button>
                </Flex>
              </div>
            </FormFields>
            <Section
              className="mt-inset gap-2"
              title={
                <>
                  模型列表 <span className="browse-count">{draft.models.length}</span>
                </>
              }
              actions={
                <Button variant="ghost" className="text-primary" size="sm" onClick={() => edit("new")}>
                  <Plus aria-hidden />
                  添加模型
                </Button>
              }
            >
              {draft.models.length ? (
                <DataList
                  className="border-t"
                  label="已添加模型"
                  rows={draft.models}
                  rowKey={(model) => model.id}
                  renderItem={(model) => (
                    <Flex align="center" gap="sm">
                      <button
                        type="button"
                        className="app-control-focus flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 text-start wrap-anywhere hover:text-primary"
                        onClick={() => edit(model)}
                      >
                        {model.type === "对话" ? (
                          <MessageSquare aria-hidden className="size-icon shrink-0 text-muted-foreground" />
                        ) : (
                          <Layers aria-hidden className="size-icon shrink-0 text-muted-foreground" />
                        )}
                        {model.id}
                      </button>
                      <span className="w-12 shrink-0 text-caption text-muted-foreground">{model.type}</span>
                    </Flex>
                  )}
                  actions={(model) => (
                    <ActionMenu
                      label={model.id + " 的更多操作"}
                      actions={[
                        { id: "edit", label: "编辑模型", icon: <Pencil />, onSelect: () => edit(model) },
                        {
                          id: "remove",
                          label: "移除模型",
                          icon: <Trash2 />,
                          destructive: true,
                          onSelect: () => remove(model),
                        },
                      ]}
                    />
                  )}
                />
              ) : (
                <Empty title="还没有添加模型" />
              )}
            </Section>
          </div>
        </Detail>
      </SplitView>
      {connection && (
        <ConnectionDialog
          mode={connection}
          draft={draft}
          items={connection === "添加服务商" ? items : items.filter((item) => item !== current)}
          close={() => setConnection(null)}
          save={(next) => {
            if (connection === "添加服务商") {
              setItems([...items, next]);
              open(items.length, next);
            } else update(next);
            setConnection(null);
          }}
        />
      )}
      {editing && (
        <ModelDialog
          model={editing}
          models={draft.models}
          close={() => edit(null)}
          save={(value) => {
            update({
              models:
                editing === "new"
                  ? [...draft.models, value]
                  : draft.models.map((item) => (item === editing ? value : item)),
            });
            edit(null);
          }}
        />
      )}
      {removing && (
        <ConfirmDialog
          open
          title="移除模型？"
          description={"从 " + draft.name + " 移除 " + removing.id + "，保存后生效。"}
          confirmLabel="移除"
          destructive
          onCancel={() => remove(null)}
          onConfirm={() => {
            update({ models: draft.models.filter((item) => item !== removing) });
            remove(null);
          }}
        />
      )}
      {discard}
    </Page>
  );
}
