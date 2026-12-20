import { useState } from "react";
import type {
  ConfigurationField,
  KnowledgeWorkspace,
  KnowledgeProviderDescriptor,
  KnowledgeJsonValue,
  KnowledgeMetadata,
} from "@mewvis/knowledge-sdk";
import { Button } from "design-system/components/ui/button";
import { KnowledgeDialog } from "./layers.js";
import type { ConnectionProfile } from "../index.js";
import { connectionError } from "../hooks/use-provider-connections.js";

function Field({
  name,
  rule,
  required,
  value = rule.default,
  change,
}: {
  name: string;
  rule: ConfigurationField;
  required: boolean;
  value: KnowledgeJsonValue | undefined;
  change: (value: KnowledgeJsonValue | undefined) => void;
}) {
  const label = rule.title ?? name;
  if (rule.type === "object") {
    const fields = (value ?? {}) as KnowledgeMetadata;
    const children = (
      <fieldset>
        {name && required && <legend>{label}</legend>}
        {Object.entries(rule.properties).map(([key, field]) => (
          <Field
            key={key}
            name={key}
            rule={field}
            required={!!rule.required?.includes(key) && (required || !!value)}
            value={fields[key]}
            change={(v) => {
              const next = { ...fields };
              if (v === undefined) delete next[key];
              else next[key] = v;
              change(Object.keys(next).length || required ? next : undefined);
            }}
          />
        ))}
      </fieldset>
    );
    return name && !required ? (
      <details>
        <summary>{label}</summary>
        {children}
      </details>
    ) : (
      children
    );
  }
  if (rule.type === "array") {
    const entries = (value ?? []) as readonly KnowledgeJsonValue[];
    return (
      <fieldset>
        <legend>{label}</legend>
        {entries.map((item, i) => (
          <div key={i}>
            <Field
              name={label + " " + (i + 1)}
              rule={rule.items}
              required
              value={item}
              change={(v) =>
                change(
                  entries.map((entry, j) => (i === j ? (v ?? null) : entry)),
                )
              }
            />
            <Button
              variant="ghost"
              type="button"
              onClick={() => change(entries.filter((_, j) => i !== j))}
            >
              移除
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          onClick={() => change([...entries, rule.items.default ?? null])}
        >
          添加{label}
        </Button>
      </fieldset>
    );
  }
  return (
    <label>
      {rule.type === "boolean" ? (
        <>
          <input
            type="checkbox"
            checked={value === true}
            onChange={(e) => change(e.target.checked)}
          />{" "}
          {label}
        </>
      ) : (
        <>
          {label}
          {required ? " *" : ""}
          {rule.type === "string" && rule.enum ? (
            <select
              className="knowledge-input"
              required={required}
              value={String(value ?? "")}
              onChange={(e) => change(e.target.value || undefined)}
            >
              <option value="">请选择</option>
              {rule.enum.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          ) : (
            <input
              className="knowledge-input"
              autoComplete="off"
              required={required}
              {...(rule.type === "string"
                ? {
                    type: rule.writeOnly
                      ? "password"
                      : rule.format === "uri"
                        ? "url"
                        : "text",
                    minLength: rule.minLength,
                  }
                : {
                    type: "number",
                    min: rule.minimum,
                    max: rule.maximum,
                    step: rule.type === "integer" ? 1 : "any",
                  })}
              value={String(value ?? "")}
              onChange={(e) =>
                change(
                  !e.target.value
                    ? undefined
                    : rule.type === "string"
                      ? e.target.value
                      : e.target.valueAsNumber,
                )
              }
            />
          )}
        </>
      )}
      {rule.description && <small>{rule.description}</small>}
    </label>
  );
}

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
  const [editing, setEditing] = useState<ConnectionProfile>();
  const [name, setName] = useState("");
  const [provider, setProvider] = useState(providers[0]?.id ?? "");
  const [config, setConfig] = useState<KnowledgeMetadata>({});
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(initialError);
  const [test, setTest] = useState("");
  const descriptor = providers.find((d) => d.id === provider);
  function edit(profile?: ConnectionProfile) {
    setConfirmRemove(false);
    setEditing(profile);
    setName(profile?.name ?? "");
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
  const active = profiles.find((p) => p.id === activeId);
  const content = (
    <>
      {profiles.length > 0 && (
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
      {providers.length > 0 && (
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
            {(profiles.length > 0 || editing) && (
              <div className="knowledge-profile-heading">
                <h3>{editing ? "编辑连接" : "新增连接"}</h3>
                {editing && (
                  <Button type="button" variant="ghost" onClick={() => edit()}>
                    新增连接
                  </Button>
                )}
              </div>
            )}
            <label>
              连接名称
              <input
                className="knowledge-input"
                value={name}
                required
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              服务商
              <select
                className="knowledge-input"
                value={provider}
                disabled={!!editing}
                onChange={(e) => {
                  setProvider(e.target.value);
                  setConfig({});
                }}
              >
                {!descriptor && (
                  <option value={provider} disabled>
                    该服务商不可用
                  </option>
                )}
                {providers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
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
                change={(v) => setConfig(v as KnowledgeMetadata)}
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
                  {pending ? "处理中…" : "保存并切换"}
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
        <h2>供应商连接</h2>
        <p className="knowledge-muted">
          {profiles.length
            ? "请选择已有连接或添加供应商。"
            : "选择供应商并填写连接信息，开始使用知识库。"}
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
