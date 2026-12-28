import { useState, useRef } from "react";
import { FolderOpen } from "lucide-react";
import type { InputValues, TemplateManifest } from "../../templates/contracts";
import type { Repository } from "./repository";
import { Dialog } from "./Dialog";
import { message } from "../host/files";

export type SaveTarget = { name: string; parent: string; folder: string };
type Options = { templateId?: string; inputs: InputValues };
type Props = {
  repository: Repository;
  initialName?: string;
  templates?: TemplateManifest[];
  initialTemplate?: string;
  close: () => void;
  title: string;
  submit: (target: SaveTarget, options: Options) => Promise<void>;
};
export function TemplateInputs({
  manifest,
  values,
  set,
}: {
  manifest: TemplateManifest;
  values: InputValues;
  set: (value: InputValues) => void;
}) {
  return (
    <>
      {manifest.inputs.map((f) => (
        <label key={f.id} className="gs-field">
          <span>{f.label}</span>
          {f.type === "enum" ? (
            <select
              aria-label={f.label}
              value={String(values[f.id] ?? f.default)}
              onChange={(e) => set({ ...values, [f.id]: e.target.value })}
            >
              {f.choices?.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          ) : f.type === "boolean" ? (
            <input
              type="checkbox"
              checked={!!(values[f.id] ?? f.default)}
              onChange={(e) => set({ ...values, [f.id]: e.target.checked })}
            />
          ) : (
            <input
              required
              type={f.type === "string" ? "text" : "number"}
              min={f.min}
              max={f.max}
              step={f.type === "integer" ? 1 : "any"}
              value={String(values[f.id] ?? f.default)}
              onChange={(e) =>
                set({
                  ...values,
                  [f.id]:
                    f.type === "string" || !e.target.value
                      ? e.target.value
                      : Number(e.target.value),
                })
              }
            />
          )}
        </label>
      ))}
    </>
  );
}
export function CreateProjectDialog({
  repository,
  templates,
  initialTemplate,
  initialName,
  title,
  submit,
  close,
}: Props) {
  const [name, setName] = useState(initialName ?? "");
  const [id, setId] = useState(initialTemplate ?? "");
  const [directory, setDir] = useState(""),
    [inputs, setInputs] = useState<InputValues>({});
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const manifest = templates?.find((x) => x.id === id);
  async function perform(fn: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  function choose() {
    void perform(async () => {
      const selected = await repository.selectDirectory();
      if (selected) setDir(selected);
    });
  }
  const controls = useRef<HTMLFieldSetElement>(null);
  function confirm() {
    if (busy || !name.trim()) return;
    for (const input of controls.current?.querySelectorAll("input,select") ??
      [])
      if (!(input as HTMLInputElement).reportValidity()) return;
    if (!directory) {
      setError("请先选择存放目录。");
      return;
    }
    void perform(() =>
      submit(
        { parent: directory, name: name.trim(), folder: name.trim() },
        { templateId: id || undefined, inputs },
      ),
    );
  }
  return (
    <Dialog title={title} close={close} busy={busy}>
      <fieldset
        ref={controls}
        disabled={busy}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            !e.nativeEvent.isComposing &&
            e.target instanceof HTMLInputElement
          ) {
            e.preventDefault();
            confirm();
          }
        }}
      >
        {templates && (
          <label className="gs-field">
            <span>起始内容</span>
            <select
              aria-label="起始内容"
              value={id}
              onChange={(e) => {
                setId(e.target.value);
                setInputs({});
              }}
            >
              <option value="">空白游戏</option>
              {templates.map((t) => (
                <option value={t.id} key={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {manifest && (
          <TemplateInputs manifest={manifest} values={inputs} set={setInputs} />
        )}
        <label className="gs-field">
          <span>项目名称</span>
          <input
            value={name}
            required
            autoFocus
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            placeholder="我的游戏"
          />
        </label>
        <div className="gs-directory">
          <button type="button" onClick={choose}>
            <FolderOpen />
            选择目录
          </button>
          <small>
            {directory
              ? directory + "/" + (name.trim() || "项目名称")
              : "将在所选目录中新建同名文件夹。"}
          </small>
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <footer>
        <button type="button" disabled={busy} onClick={close}>
          取消
        </button>
        <button
          type="button"
          onClick={confirm}
          disabled={busy || !name.trim()}
          className="gs-primary"
        >
          {busy ? "处理中…" : templates ? "创建项目" : "保存项目"}
        </button>
      </footer>
    </Dialog>
  );
}
