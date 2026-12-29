import { useEffect, useState } from "react";
import { Check, LoaderCircle } from "lucide-react";
import { SettingsSection } from "design-system/components/layout/settings-section";
import { SettingsRow } from "design-system/components/settings-row";
import { NativeSelect } from "design-system/components/ui/native-select";
import { Switch } from "design-system/components/ui/switch";

const models = ["Atlas Pro", "Atlas Flash", "Orion Vision", "Ember Chat"];
const initial = { main: "Atlas Pro", backup: "Atlas Flash", auto: true, notify: true };

export const Example = () => {
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const pending = saved !== values;
  // Coalesce rapid changes. A real page supplies its own persistence action.
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setSaved(values), 500);
    return () => clearTimeout(timer);
  }, [pending, values]);

  return (
    <SettingsSection
      title="对话偏好"
      description="仅对新建对话生效"
      className="w-full"
      actions={
        <output
          className={"flex items-center gap-1.5 text-caption " + (pending ? "text-muted-foreground" : "text-success")}
        >
          {pending ? (
            <LoaderCircle className="size-icon motion-safe:animate-spin" aria-hidden />
          ) : (
            <Check className="size-icon" aria-hidden />
          )}
          {pending ? "正在保存" : "已自动保存"}
        </output>
      }
    >
      <SettingsRow title="默认模型" layout="responsive" description="开始对话时优先使用此模型。">
        {(control) => (
          <NativeSelect
            {...control}
            value={values.main}
            onChange={(event) => {
              const main = event.target.value;
              setValues((prev) => ({ ...prev, main, backup: main === prev.backup ? prev.main : prev.backup }));
            }}
          >
            {models.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </NativeSelect>
        )}
      </SettingsRow>
      <SettingsRow title="自动切换模型" description="默认模型暂时不可用时，改用备用模型。">
        {(control) => (
          <Switch {...control} checked={values.auto} onCheckedChange={(auto) => setValues({ ...values, auto })} />
        )}
      </SettingsRow>
      <SettingsRow
        title="备用模型"
        layout="responsive"
        description={values.auto ? "可选择其他已启用的模型。" : "开启自动切换后可选。"}
      >
        {(control) => (
          <NativeSelect
            {...control}
            disabled={!values.auto}
            value={values.backup}
            onChange={(event) => setValues({ ...values, backup: event.target.value })}
          >
            {models
              .filter((name) => name !== values.main)
              .map((name) => (
                <option key={name}>{name}</option>
              ))}
          </NativeSelect>
        )}
      </SettingsRow>
      <SettingsRow
        title="切换时提醒"
        description={values.auto ? "在对话中显示实际使用的模型。" : "开启自动切换后可用。"}
      >
        {(control) => (
          <Switch
            {...control}
            disabled={!values.auto}
            checked={values.auto && values.notify}
            onCheckedChange={(notify) => setValues({ ...values, notify })}
          />
        )}
      </SettingsRow>
    </SettingsSection>
  );
};
