import { useState } from "react";
import { SettingsRow } from "design-system/components/settings-row";
import { Switch } from "design-system/components/ui/switch";

export const Example = () => {
  const [keep, setKeep] = useState(true);
  return (
    <SettingsRow
      title="保留未发送的草稿"
      className="w-full"
      description={keep ? "切换对话后，输入的内容会保留在原对话中。" : "离开对话时清空输入框。"}
    >
      {(control) => <Switch {...control} checked={keep} onCheckedChange={setKeep} />}
    </SettingsRow>
  );
};
