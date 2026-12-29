import { useState } from "react";
import { SettingsRow } from "design-system/components/settings-row";
import { Textarea } from "design-system/components/ui/textarea";

export const Example = () => {
  const [signature, setSignature] = useState("由我的工作台发出");
  return (
    <SettingsRow
      title="分享签名"
      layout="stacked"
      description="分享笔记时附在正文末尾，留空可隐藏签名。"
      className="w-full"
    >
      {(control) => (
        <Textarea
          {...control}
          value={signature}
          maxLength={120}
          onChange={(event) => setSignature(event.target.value)}
        />
      )}
    </SettingsRow>
  );
};
