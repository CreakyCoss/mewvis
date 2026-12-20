import { useEffect, useId, useRef, useState } from "react";
import type {
  KnowledgeWorkspace,
  KnowledgeProviderDescriptor,
  KnowledgeMetadata,
} from "@mewvis/knowledge-sdk";
import { Button } from "design-system/components/ui/button";
import { Database, Plus } from "lucide-react";
import { Input } from "design-system/components/ui/input";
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
}: {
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
  const picker = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => picker.current?.abort(), []);
  const [adding, setAdding] = useState(!profiles.length);
  const [editing, setEditing] = useState<ConnectionProfile>();
  const [name, setName] = useState(providers[0]?.name ?? "");
  const [provider, setProvider] = useState(providers[0]?.id ?? "");
  const [config, setConfig] = useState<KnowledgeMetadata>({});
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(initialError);
  useEffect(() => setError(initialError), [initialError]);
  const [test, setTest] = useState("");
  const descriptor = providers.find((d) => d.id === provider);
  function edit(profile?: ConnectionProfile) {
    setConfirmRemove(false);
    setEditing(profile);
    setAdding(!profile);
    setName(profile?.name ?? providers[0]?.name ?? "");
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
  const active = profiles.find((p) => p.id === activeId);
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
            {profiles.length > 0 && (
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
            <div>
              <label htmlFor={id + "-provider"}>供应商</label>
              <KnowledgeSelect
                id={id + "-provider"}
                value={provider}
                options={providers.map((d) => ({ value: d.id, label: d.name }))}
                disabled={!!editing || pending}
                onChange={(value) => {
                  if (!name.trim() || name === descriptor?.name)
                    setName(providers.find((d) => d.id === value)?.name ?? "");
                  setProvider(value);
                  setConfig({});
                  setError("");
                  setTest("");
                }}
              />
            </div>
            <div>
              <label htmlFor={id + "-name"}>显示名称</label>
              <Input
                id={id + "-name"}
                value={name}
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
                  disabled={!descriptor}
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
                <Button type="submit" disabled={!descriptor || !name.trim()}>
                  {pending ? "处理中…" : activeId ? "保存并切换" : "保存并继续"}
                </Button>
              </div>
            )}
          </fieldset>
        </form>
      )}
    </>
  );

  // With no active provider, keep the host navigation and service settings accessible.
  if (!activeId)
    return (
      <section className="knowledge-connections knowledge-setup-panel">
        <span className="knowledge-icon-tile">
          <Database />
        </span>
        <h2>{profiles.length ? "供应商连接" : "添加知识库供应商"}</h2>
        <p className="knowledge-muted">
          {profiles.length
            ? "请选择已有连接或添加供应商。"
            : "服务已连接。选择供应商，配置知识库的数据来源。"}
        </p>
        {content}
      </section>
    );
  return (
    <KnowledgeDialog
      className="knowledge-connections"
      title="供应商连接"
      busy={pending}
      onClose={onClose}
      description={
        active
          ? "当前使用「" +
            active.name +
            "」。切换连接会同时切换知识库、文档与任务。"
          : "请选择已有连接或添加供应商。"
      }
    >
      {content}
    </KnowledgeDialog>
  );
}
