import { useRef, useState } from "react";
import { FormDialog } from "design-system/components/form-dialog";
import { Input } from "design-system/components/ui/input";
import { NativeSelect, NativeSelectOption } from "design-system/components/ui/native-select";
import { credentials, modelTypes, validEndpoint, type Model, type Provider } from "./providers";

function CredentialPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="grid gap-1.5">
      API 密钥
      <NativeSelect value={value} onChange={(e) => onChange(e.target.value)} className="w-full">
        {credentials.map((key) => (
          <NativeSelectOption key={key}>{key}</NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  );
}

export type ConnectionEditor = "添加服务商" | "修改服务商名称" | "更换凭据";
export function ConnectionDialog({
  mode,
  draft,
  items,
  save,
  close,
}: {
  mode: ConnectionEditor;
  draft: Provider;
  items: Provider[];
  save: (value: Provider) => void;
  close: () => void;
}) {
  const create = mode === "添加服务商";
  const showName = mode !== "更换凭据";
  const [name, setName] = useState(create ? "" : draft.name);
  const [endpoint, setEndpoint] = useState(create ? "" : draft.endpoint);
  const [credential, setCredential] = useState(create ? credentials[2]! : draft.credential);
  const duplicate = items.some((item) => item.name.toLowerCase() === name.trim().toLowerCase());
  const invalid = create && !validEndpoint(endpoint);
  const input = useRef<HTMLInputElement>(null);
  return (
    <FormDialog
      open
      title={mode}
      onRequestClose={close}
      initialFocusRef={input}
      submitDisabled={invalid || !name.trim() || duplicate}
      submitLabel={create ? "添加" : "确定"}
      onSubmit={() =>
        save({
          ...draft,
          name: name.trim(),
          endpoint: endpoint.trim(),
          credential,
          ...(create && { enabled: true, models: [] }),
        })
      }
    >
      {showName && (
        <label className="grid gap-1.5">
          服务商名称
          <Input
            ref={input}
            value={name}
            maxLength={28}
            required
            onChange={(e) => setName(e.target.value)}
            aria-invalid={duplicate}
          />
          {duplicate && (
            <span role="alert" className="text-caption text-destructive">
              已存在同名服务商
            </span>
          )}
        </label>
      )}
      {create && (
        <label className="grid gap-1.5">
          接口地址
          <Input
            type="url"
            placeholder="https://"
            required
            spellCheck={false}
            autoComplete="off"
            value={endpoint}
            onChange={(e) => setEndpoint(e.target.value)}
            aria-invalid={!!endpoint && invalid}
          />
          {endpoint && invalid && (
            <span role="alert" className="text-caption text-destructive">
              请输入有效的 HTTP 或 HTTPS 地址
            </span>
          )}
        </label>
      )}
      {mode !== "修改服务商名称" && (
        <>
          <CredentialPicker value={credential} onChange={setCredential} />
          <p className="text-caption text-muted-foreground">使用示例凭据，不会连接模型服务。</p>
        </>
      )}
    </FormDialog>
  );
}

export function ModelDialog({
  model,
  models,
  save,
  close,
}: {
  model: Model | "new";
  models: Model[];
  save: (item: Model) => void;
  close: () => void;
}) {
  const create = model === "new";
  const [name, setName] = useState(create ? "" : model.id);
  const [type, setType] = useState(create ? "对话" : model.type);
  const id = name.trim();
  const conflict = models.some((item) => item !== model && item.id === id);
  const input = useRef<HTMLInputElement>(null);
  return (
    <FormDialog
      open
      title={create ? "添加模型" : "编辑模型"}
      submitLabel={create ? "添加" : "确定"}
      initialFocusRef={input}
      onRequestClose={close}
      onSubmit={() => save({ id, type })}
      submitDisabled={!id || conflict}
    >
      <label className="grid gap-1.5">
        模型 ID
        <Input
          ref={input}
          required
          aria-invalid={conflict}
          value={name}
          spellCheck={false}
          maxLength={100}
          onChange={(e) => setName(e.target.value)}
        />
        {conflict && (
          <span role="alert" className="text-caption text-destructive">
            这个模型已在列表中
          </span>
        )}
      </label>
      <label className="grid gap-1.5">
        模型类型
        <NativeSelect className="w-full" value={type} onChange={(e) => setType(e.target.value)}>
          {modelTypes.map((item) => (
            <NativeSelectOption key={item}>{item}</NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
    </FormDialog>
  );
}
