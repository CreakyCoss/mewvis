import { useEffect, useState } from "react";
import { Checkbox } from "design-system/components/ui/checkbox";
import { getSkills } from "@/api/skills";
import { listAgentRuntimeTools } from "@/api/agent-runtime";
import type { SaveAgentInput } from "./types";

type Choice = { id: string; label: string; description?: string | null };

const loaders = {
  skillKeys: async () =>
    (await getSkills()).skills.map(({ key, name, description }) => ({ id: key, label: name, description })),
  toolNames: async () =>
    (await listAgentRuntimeTools()).tools.map(({ name, label, description }) => ({ id: name, label, description })),
};

function CapabilityList({
  field,
  values,
  onChange,
}: {
  field: keyof typeof loaders;
  values: string[];
  onChange: (ids: string[]) => void;
}) {
  const [options, setOptions] = useState<Choice[] | null>();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let current = true;
    setOptions(undefined);
    void loaders[field]().then(
      (items) => {
        if (current) setOptions([...new Map(items.map((item) => [item.id, item])).values()]);
      },
      () => {
        if (current) setOptions(null);
      },
    );
    return () => {
      current = false;
    };
  }, [field, revision]);

  const skill = field === "skillKeys";
  const title = skill ? "技能" : "工具";
  const selected = new Set(values);
  const missing = new Set(values);
  options?.forEach(({ id }) => missing.delete(id));
  const items = [...(options ?? []), ...[...missing].map((id) => ({ id, label: id, description: "当前不可用" }))];
  const all = options?.every(({ id }) => selected.has(id));
  return (
    <section aria-label={title} className="not-first:mt-4 not-first:border-t not-first:pt-[15px]">
      <div className="flex min-h-6 items-center gap-2.5">
        <h3 className="text-[15px] font-semibold">{title}</h3>
        <span className="text-[12.5px] text-muted-foreground">
          {!skill && !values.length ? "沿用聊天" : "已选 " + values.length + (options ? " / " + items.length : "")}
        </span>
        {skill && !!options?.length && (
          <button
            type="button"
            className="ml-auto text-[13px] font-medium text-primary hover:underline"
            onClick={() => onChange(all ? [...missing] : items.map(({ id }) => id))}
          >
            {all ? "取消全选" : "全选"}
          </button>
        )}
        {!skill && !!values.length && (
          <button
            type="button"
            className="ml-auto text-[13px] font-medium text-primary hover:underline"
            onClick={() => onChange([])}
          >
            改用聊天工具
          </button>
        )}
      </div>
      <p className="mt-0.5 mb-2.5 text-[12.5px]/[19px] text-muted-foreground">
        {skill
          ? "智能体会自动加载所选技能的指令。"
          : values.length
            ? "智能体只能使用勾选的工具，仍受工作区权限限制。"
            : "当前沿用聊天设置。勾选工具后，智能体只能使用所选工具。"}
      </p>
      {!options ? (
        <p role="status" className="py-2 text-[13px] text-muted-foreground">
          {options === undefined ? (
            "正在加载" + title + "…"
          ) : (
            <>
              {title}加载失败，已有绑定会保留。
              <button type="button" className="ml-2 text-primary" onClick={() => setRevision((v) => v + 1)}>
                重试
              </button>
            </>
          )}
        </p>
      ) : !items.length ? (
        <p className="py-2 text-[13px] text-muted-foreground">暂无可绑定的{title}</p>
      ) : (
        <div
          className={
            skill
              ? "agent-skills divide-y overflow-hidden rounded-[9px] border border-input"
              : "grid grid-cols-2 gap-2 sm:grid-cols-4"
          }
        >
          {items.map(({ id, label, description }) => (
            <label
              key={id}
              title={[label, id, description].filter(Boolean).join(" · ")}
              className={
                skill
                  ? "agent-skill"
                  : "agent-choice min-h-11 justify-between gap-2 rounded-[8px] pr-[11px] pl-3 sm:min-h-9"
              }
            >
              <span className={skill ? "truncate text-[13.5px]/[19px] font-medium" : "truncate text-[13px]/[18px]"}>
                {label}
                {!skill && missing.has(id) && "（不可用）"}
              </span>
              {skill && <span className="truncate text-[12.5px]/[18px] text-muted-foreground">{description}</span>}
              <Checkbox
                checked={selected.has(id)}
                onCheckedChange={(checked) => onChange(checked ? [...values, id] : values.filter((key) => key !== id))}
              />
            </label>
          ))}
        </div>
      )}
    </section>
  );
}

export function AgentCapabilityBinding({
  draft,
  patch,
}: {
  draft: SaveAgentInput;
  patch: (value: Partial<SaveAgentInput>) => void;
}) {
  return (
    <>
      <CapabilityList field="skillKeys" values={draft.skillKeys} onChange={(skillKeys) => patch({ skillKeys })} />
      <CapabilityList field="toolNames" values={draft.toolNames} onChange={(toolNames) => patch({ toolNames })} />
    </>
  );
}
