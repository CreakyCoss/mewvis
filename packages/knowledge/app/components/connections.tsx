import { useEffect, useId, useRef, useState } from "react";
import type {
  KnowledgeWorkspace,
  KnowledgeProviderDescriptor,
  KnowledgeMetadata,
} from "@mewvis/knowledge-sdk";
import { Button } from "design-system/components/ui/button";
import { Plus, ArrowRight, HardDrive, Cloud } from "lucide-react";
import { Input } from "design-system/components/ui/input";
import { KnowledgeWelcome } from "./welcome.js";
import { directoryKey } from "./helpers.js";
import { Field } from "./field.js";
import { KnowledgeDialog, KnowledgeSelect } from "./layers.js";
import type { ConnectionProfile } from "../index.js";
import { connectionError } from "../hooks/use-provider-connections.js";

export function Connections({
  knowledge,
  providers,
  initialError,
  profiles,
  activeId,
  onSelect,
  onRemove,
  onClose,
  target,
}: {
  target?: ConnectionProfile | "new";
  initialError: string;
  knowledge: KnowledgeWorkspace;
  providers: readonly KnowledgeProviderDescriptor[];
  profiles: readonly ConnectionProfile[];
  activeId: string | undefined;
  onSelect: (profile: ConnectionProfile, saved?: boolean) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const id = useId();
  const primary = providers.length > 4 ? providers.slice(0, 2) : providers;
  const more = providers.slice(primary.length);
  function initialName(d?: KnowledgeProviderDescriptor) {
    const value = directoryKey(d) ? "本机" : (d?.name ?? "");
    return profiles.some((p) => p.name === value) ? "" : value;
  }
  const picker = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => picker.current?.abort(), []);
  const [adding, setAdding] = useState(target === "new" || !profiles.length);
  const [editing, setEditing] = useState<ConnectionProfile | undefined>(
    target === "new" ? undefined : target,
  );
  const [name, setName] = useState(editing?.name ?? initialName(providers[0]));
  const [provider, setProvider] = useState(
    editing?.provider ?? providers[0]?.id ?? "",
  );
  const [config, setConfig] = useState<KnowledgeMetadata>(
    editing?.config ?? {},
  );
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(initialError);
  useEffect(() => setError(initialError), [initialError]);
  const [test, setTest] = useState("");
  const descriptor = providers.find((d) => d.id === provider);
  const missing = descriptor?.configSchema.required?.some((key) => {
    if (editing?.configuredSecrets?.includes(key)) return false;
    const field = descriptor.configSchema.properties[key];
    const value = config[key] ?? field?.default;
    return (
      value === undefined ||
      (field?.type === "string" &&
        !!field.minLength &&
        typeof value === "string" &&
        !value.trim())
    );
  });
  function edit(profile?: ConnectionProfile) {
    setConfirmRemove(false);
    setEditing(profile);
    setAdding(!profile);
    setName(profile?.name ?? initialName(providers[0]));
    setProvider(profile?.provider ?? providers[0]?.id ?? "");
    setConfig(profile?.config ?? {});
    setError("");
    setTest("");
  }
  async function run(action: () => Promise<void>) {
    setPending(true);
    setError("");
    setTest("");
    try {
      await action();
    } catch (e) {
      setError(connectionError(e));
    } finally {
      setPending(false);
    }
  }
  function selectDirectory(change: (directory: string) => void) {
    void run(async () => {
      const controller = new AbortController();
      picker.current = controller;
      try {
        const directory = await knowledge.system.selectDirectory({
          signal: controller.signal,
        });
        if (directory !== null && !controller.signal.aborted) change(directory);
      } catch {
        if (!controller.signal.aborted)
          setError("目录选择未完成，请重试或手动输入服务端路径。");
      } finally {
        picker.current = undefined;
      }
    });
  }
  function changeProvider(value: string) {
    if (!name.trim() || name === initialName(descriptor))
      setName(initialName(providers.find((d) => d.id === value)));
    setProvider(value);
    setConfig({});
    setError("");
    setTest("");
  }
  const content = (
    <>
      {profiles.length > 0 && !editing && !adding && (
        <div className="knowledge-profile-list">
          {profiles.map((p) => (
            <div key={p.id}>
              <div>
                <strong>{p.name}</strong>
                <small>
                  {providers.find((d) => d.id === p.provider)?.name ??
                    (p.readOnly ? "由启动配置提供" : p.provider)}
                </small>
              </div>
              <div className="knowledge-profile-actions">
                {!p.readOnly && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => edit(p)}
                  >
                    编辑
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending || activeId === p.id}
                  onClick={() =>
                    void run(async () => {
                      if (!p.readOnly) edit(p);
                      await onSelect(p);
                    })
                  }
                >
                  {activeId === p.id ? "使用中" : "切换"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      {providers.length > 0 && !editing && !adding && profiles.length > 0 && (
        <Button type="button" variant="outline" onClick={() => edit()}>
          <Plus />
          新增连接
        </Button>
      )}
      {error && (
        <p role="alert" className="knowledge-error">
          {error}
        </p>
      )}
      {test && (
        <p role="status" className="knowledge-success">
          {test}
        </p>
      )}
      {providers.length > 0 && (editing || adding || !profiles.length) && (
        <form
          onChange={() => {
            setConfirmRemove(false);
            setError("");
            setTest("");
          }}
          onSubmit={(e) => {
            e.preventDefault();
            if (confirmRemove || pending) return;
            void run(async () => {
              const input = { name: name.trim(), provider, config };
              const saved = editing
                ? await knowledge.connections.update(editing.id, input)
                : await knowledge.connections.create(input);
              edit(saved);
              await onSelect(saved, true);
            });
          }}
        >
          <fieldset disabled={pending}>
            {!target && profiles.length > 0 && (
              <div className="knowledge-profile-heading">
                <h3>{editing ? "编辑连接" : "新增连接"}</h3>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    edit();
                    setAdding(false);
                  }}
                >
                  返回列表
                </Button>
              </div>
            )}
            {(!target || providers.length > 1 || editing) && (
              <div>
                <label id={id + "-provider-label"}>服务类型</label>
                {!editing ? (
                  <div
                    className="knowledge-providers"
                    role="group"
                    aria-labelledby={id + "-provider-label"}
                  >
                    {primary.map((d) => {
                      const Icon = directoryKey(d) ? HardDrive : Cloud;
                      return (
                        <button
                          type="button"
                          key={d.id}
                          aria-pressed={d.id === provider}
                          onClick={() => {
                            if (d.id !== provider) changeProvider(d.id);
                          }}
                        >
                          <Icon size={15} />
                          {d.name}
                        </button>
                      );
                    })}
                    {!!more.length && (
                      <KnowledgeSelect
                        label="更多供应商"
                        placeholder="更多供应商"
                        value={
                          more.some((d) => d.id === provider) ? provider : ""
                        }
                        options={more.map((d) => ({
                          value: d.id,
                          label: directoryKey(d) ? "本地存储" : d.name,
                        }))}
                        onChange={changeProvider}
                      />
                    )}
                  </div>
                ) : (
                  <KnowledgeSelect
                    label="服务类型"
                    value={provider}
                    options={providers.map((d) => ({
                      value: d.id,
                      label: directoryKey(d) ? "本地存储" : d.name,
                    }))}
                    disabled={!!editing || pending}
                    onChange={changeProvider}
                  />
                )}
              </div>
            )}
            <div>
              <label htmlFor={id + "-name"}>连接备注名</label>
              <Input
                id={id + "-name"}
                value={name}
                placeholder="例如，研发中心"
                required
                maxLength={120}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            {!!editing?.configuredSecrets?.length && (
              <small>
                密钥留空会沿用已保存的值，更换服务地址时请重新填写。
              </small>
            )}
            {descriptor && (
              <Field
                key={provider}
                name=""
                rule={{
                  ...descriptor.configSchema,
                  required: (descriptor.configSchema.required ?? []).filter(
                    (key) => !editing?.configuredSecrets?.includes(key),
                  ),
                }}
                value={config}
                required
                change={(v) => {
                  setTest("");
                  setConfirmRemove(false);
                  setError("");
                  setConfig(v as KnowledgeMetadata);
                }}
                pick={
                  knowledge.system.canSelectDirectory
                    ? selectDirectory
                    : undefined
                }
              />
            )}
            {editing && confirmRemove ? (
              <div role="alert">
                <p>
                  确认移除「{editing.name}」的连接记录？知识库和文件将保留。
                </p>
                <div className="knowledge-profile-actions">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirmRemove(false)}
                  >
                    取消
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() =>
                      void run(async () => {
                        await onRemove(editing.id);
                        edit();
                        setAdding(false);
                      })
                    }
                  >
                    确认移除
                  </Button>
                </div>
              </div>
            ) : (
              <div className="knowledge-profile-actions">
                {editing && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setConfirmRemove(true)}
                  >
                    移除记录
                  </Button>
                )}
                <Button
                  type="button"
                  disabled={!descriptor || missing}
                  variant="outline"
                  onClick={() =>
                    void run(async () => {
                      const result = await knowledge.connections.test(
                        {
                          provider,
                          config,
                        },
                        editing?.id,
                      );
                      setTest(
                        result.status === "ready"
                          ? "连接正常"
                          : result.status === "unavailable"
                            ? "服务不可用"
                            : "服务部分可用",
                      );
                    })
                  }
                >
                  测试连接
                </Button>
                <Button
                  type="submit"
                  disabled={!descriptor || missing || !name.trim()}
                >
                  {pending ? (
                    "处理中…"
                  ) : editing ? (
                    "保存修改"
                  ) : (
                    <>
                      {directoryKey(descriptor)
                        ? "使用此目录"
                        : "连接并查看知识库"}
                      <ArrowRight />
                    </>
                  )}
                </Button>
              </div>
            )}
          </fieldset>
        </form>
      )}
    </>
  );

  if (!activeId && !target)
    return (
      <KnowledgeWelcome
        stage="link"
        title={profiles.length ? "管理连接" : "连接已有服务"}
        subtitle={
          profiles.length
            ? "请选择已有连接或添加供应商。"
            : "选择本机目录，或接入已有的知识库。"
        }
      >
        <div className="knowledge-connections box">{content}</div>
      </KnowledgeWelcome>
    );
  return (
    <KnowledgeDialog
      className="knowledge-connections"
      title={
        target
          ? editing
            ? "连接设置"
            : directoryKey(descriptor)
              ? "添加本地目录"
              : "连接已有服务"
          : "管理连接"
      }
      busy={pending}
      onClose={onClose}
      dismissOnBackdrop={false}
    >
      {content}
    </KnowledgeDialog>
  );
}
