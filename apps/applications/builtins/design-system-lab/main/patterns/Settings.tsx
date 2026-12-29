import { useState } from "react";
import { Bell, BookOpen, Check, SlidersHorizontal } from "lucide-react";
import { SettingsPage } from "design-system/components/layout/settings-page";
import { Grid } from "design-system/components/layout/grid";
import { MultiSelect } from "design-system/components/multi-select";
import { NumberInput } from "design-system/components/number-input";
import { TimePicker } from "design-system/components/time-picker";
import { SettingsRow } from "design-system/components/settings-row";
import { Input } from "design-system/components/ui/input";
import { NativeSelect, NativeSelectOption } from "design-system/components/ui/native-select";
import { Switch } from "design-system/components/ui/switch";
import { useSimulatedSave } from "./libraries";
import type { ScenarioProps } from "./catalog";
import { useDraftGuard, type LeaveGuard } from "./useDraftGuard";

const topics = [
  { value: "document", label: "文档更新" },
  { value: "comment", label: "评论" },
  { value: "member", label: "新成员" },
];
const defaults = {
  days: 365 as number | null,
  topics: ["document", "comment"],
  name: "产品设计规范",
  language: "zh",
  archive: false,
  index: true,
  digest: true,
  time: "09:00",
};
type Preferences = typeof defaults;

function validate(draft: Preferences) {
  if (!draft.name.trim()) return "请填写知识库名称";
  if (draft.archive && (!draft.days || draft.days < 1 || draft.days > 3650)) return "请填写 1 至 3650 天的归档期限";
  if (draft.digest && !draft.topics.length) return "请选择摘要内容";
  return "";
}

export function Settings({ scenario, recover, guard }: ScenarioProps & { guard: LeaveGuard }) {
  const [saved, setSaved] = useState(defaults);
  const [draft, setDraft] = useState(defaults);
  const [failed, setFailed] = useState(false);
  const { pending, save } = useSimulatedSave();
  const dirty = (Object.keys(saved) as (keyof Preferences)[]).some((key) =>
    key === "topics"
      ? saved.topics.length !== draft.topics.length || saved.topics.some((value) => !draft.topics.includes(value))
      : saved[key] !== draft[key],
  );
  const problem = validate(draft);

  function update(patch: Partial<Preferences>) {
    if (pending) return;
    setDraft((current) => ({ ...current, ...patch }));
    setFailed(false);
  }
  function reset() {
    setDraft(saved);
    setFailed(false);
  }
  const { requestLeave, discard } = useDraftGuard(dirty, pending, reset, guard);
  function submit() {
    if (pending || !dirty || problem) return;
    setFailed(false);
    save(() => {
      if (scenario === "failSave") {
        setFailed(true);
        recover();
      } else {
        const next = { ...draft, name: draft.name.trim() };
        setSaved(next);
        setDraft(next);
      }
    });
  }

  function toggle(key: "archive" | "index" | "digest", title: string, description: string) {
    return (
      <SettingsRow title={title} description={description} className="border-t">
        {(control) => (
          <Switch
            {...control}
            disabled={pending}
            checked={draft[key]}
            onCheckedChange={(value) => update({ [key]: value })}
          />
        )}
      </SettingsRow>
    );
  }

  return (
    <>
      <SettingsPage
        header={{ title: "知识库设置", description: saved.name }}
        sections={[
          {
            id: "general",
            title: "基本信息",
            icon: <BookOpen />,
            description: "名称和默认语言对所有成员可见。",
            content: (
              <Grid columns={2} minColumnWidth="13rem">
                <label className="grid content-start gap-2">
                  知识库名称
                  <Input
                    value={draft.name}
                    maxLength={40}
                    required
                    aria-invalid={!draft.name.trim()}
                    onChange={(e) => update({ name: e.target.value })}
                  />
                </label>
                <label className="grid content-start gap-2">
                  默认语言
                  <NativeSelect
                    className="w-full"
                    value={draft.language}
                    onChange={(e) => update({ language: e.target.value })}
                  >
                    <NativeSelectOption value="zh">简体中文</NativeSelectOption>
                    <NativeSelectOption value="en">English</NativeSelectOption>
                  </NativeSelect>
                </label>
              </Grid>
            ),
          },
          {
            id: "content",
            title: "内容管理",
            icon: <SlidersHorizontal />,
            description: "调整文档的搜索和归档方式。",
            content: (
              <div>
                {toggle("index", "全文索引", "搜索结果包含文档正文。")}
                {toggle("archive", "自动归档", "将长时间未更新的文档移至归档。")}
                {draft.archive && (
                  <SettingsRow
                    title="归档期限"
                    description="以天为单位，最长 3650 天。"
                    layout="responsive"
                    className="border-t"
                  >
                    {(control) => (
                      <NumberInput
                        {...control}
                        label="归档期限"
                        aria-invalid={!draft.days || draft.days < 1 || draft.days > 3650}
                        min={1}
                        max={3650}
                        value={draft.days}
                        disabled={pending}
                        onValueChange={(days) => update({ days })}
                      />
                    )}
                  </SettingsRow>
                )}
              </div>
            ),
          },
          {
            id: "notifications",
            title: "消息通知",
            icon: <Bell />,
            description: "设置团队动态摘要的接收时间。",
            content: (
              <div>
                {toggle("digest", "每日摘要", "按选定的时间汇总团队动态。")}
                {draft.digest && (
                  <>
                    <SettingsRow title="发送时间" description="使用设备所在时区。" className="border-t">
                      {(control) => (
                        <TimePicker
                          {...control}
                          label="发送时间"
                          value={draft.time}
                          disabled={pending}
                          onChange={(time) => update({ time })}
                        />
                      )}
                    </SettingsRow>
                    <SettingsRow title="摘要内容" description="至少选择一项。" layout="responsive" className="border-t">
                      {(control) => (
                        <MultiSelect
                          {...control}
                          label="摘要内容"
                          aria-invalid={!draft.topics.length}
                          options={topics}
                          disabled={pending}
                          value={draft.topics}
                          onChange={(next) => update({ topics: next })}
                        />
                      )}
                    </SettingsRow>
                  </>
                )}
              </div>
            ),
          },
        ]}
        form={{
          label: "知识库设置",
          status: pending ? (
            "正在保存"
          ) : failed ? (
            <span className="text-destructive">保存失败，已保留修改</span>
          ) : problem ? (
            <span className="text-destructive">{problem}</span>
          ) : dirty ? (
            "有未保存的修改"
          ) : (
            <>
              <Check aria-hidden className="size-icon text-success" />
              已保存
            </>
          ),
          onCancel: () => requestLeave(reset),
          cancelDisabled: !dirty,
          cancelLabel: "还原",
          onSubmit: submit,
          submitLabel: failed ? "重试" : "保存修改",
          submitDisabled: !dirty || !!problem,
          pending,
        }}
      />
      {discard}
    </>
  );
}
