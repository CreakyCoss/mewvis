import { useId } from "react";
import { FolderOpen } from "lucide-react";
import { Input } from "design-system/components/ui/input";
import { Switch } from "design-system/components/ui/switch";
import { Button } from "design-system/components/ui/button";
import type {
  ConfigurationField,
  KnowledgeJsonValue,
  KnowledgeMetadata,
} from "@mewvis/knowledge-sdk";
import { KnowledgeSelect, OptionsGroup } from "./layers.js";

export function Field({
  pick,
  name,
  rule,
  required,
  value = rule.default,
  change,
}: {
  pick: ((change: (directory: string) => void) => void) | undefined;
  name: string;
  rule: ConfigurationField;
  required: boolean;
  value: KnowledgeJsonValue | undefined;
  change: (value: KnowledgeJsonValue | undefined) => void;
}) {
  const id = useId();
  const label = rule.title ?? name;
  if (rule.type === "object") {
    const fields = (value ?? {}) as KnowledgeMetadata;
    const render = ([key, field]: [string, ConfigurationField]) => (
      <Field
        pick={pick}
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
    );
    const fieldsList = Object.entries(rule.properties);
    if (!name) {
      const basic = ([key, field]: [string, ConfigurationField]) =>
        !!rule.required?.includes(key) ||
        field.writeOnly ||
        (field.type === "string" && field.format === "directory");
      const optional = fieldsList.filter((entry) => !basic(entry));
      return (
        <>
          {fieldsList.filter(basic).map(render)}
          {optional.length > 0 && (
            <OptionsGroup title="高级设置">{optional.map(render)}</OptionsGroup>
          )}
        </>
      );
    }
    return required ? (
      <fieldset>
        <legend>{label}</legend>
        {fieldsList.map(render)}
      </fieldset>
    ) : (
      <OptionsGroup title={label}>{fieldsList.map(render)}</OptionsGroup>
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
              pick={pick}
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
  const directory = rule.type === "string" && rule.format === "directory";
  const input =
    rule.type === "boolean" ? (
      <Switch id={id} checked={value === true} onCheckedChange={change} />
    ) : rule.type === "string" && rule.enum ? (
      <KnowledgeSelect
        id={id}
        value={value === undefined ? "" : "v:" + String(value)}
        required={required}
        options={[
          ...(!required ? [{ value: "unset", label: "使用默认值" }] : []),
          ...rule.enum.map((v) => ({ value: "v:" + v, label: v })),
        ]}
        onChange={(v) => change(v === "unset" ? undefined : v.slice(2))}
      />
    ) : (
      <Input
        id={id}
        autoComplete="off"
        required={required}
        placeholder={
          directory
            ? pick
              ? "选择已有文件夹，或输入绝对路径"
              : "请输入服务端已有目录的绝对路径"
            : undefined
        }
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
    );
  return (
    <div
      className={
        rule.type === "boolean" ? "knowledge-switch-field" : "knowledge-field"
      }
    >
      <label htmlFor={id}>
        {label}
        {required ? " *" : ""}
      </label>
      {directory && pick ? (
        <div className="knowledge-directory">
          {input}
          <Button variant="outline" type="button" onClick={() => pick(change)}>
            <FolderOpen />
            选择目录
          </Button>
        </div>
      ) : (
        input
      )}
      {rule.description && <small>{rule.description}</small>}
    </div>
  );
}
