import { useEffect, useState } from "react";
import { SettingsSection } from "design-system/components/layout/settings-section";
import { StatusBar } from "design-system/components/layout/status-bar";
import { SettingsRow } from "design-system/components/settings-row";
import { Button } from "design-system/components/ui/button";
import { Switch } from "design-system/components/ui/switch";

const initial = { sync: true, attachments: false };

export const Example = () => {
  const [saved, setSaved] = useState(initial);
  const [values, setValues] = useState(initial);
  const [online, setOnline] = useState(false);
  const { sync, attachments } = values;
  const changed = saved.sync !== sync || saved.attachments !== attachments;
  // Simulate reconnecting on retry. Keep the current draft available while offline.
  useEffect(() => {
    if (!online || !changed) return;
    const timer = setTimeout(() => setSaved(values), 450);
    return () => clearTimeout(timer);
  }, [online, changed, values]);
  return (
    <SettingsSection
      title="文档同步"
      description="仅对当前工作区生效"
      variant="panel"
      divided={false}
      className="w-full"
    >
      <SettingsRow title="自动同步" description="保存时同步笔记内容。">
        {(control) => <Switch {...control} checked={sync} onCheckedChange={(sync) => setValues({ ...values, sync })} />}
      </SettingsRow>
      <SettingsRow title="同步附件" description={sync ? "包含图片与文档，可能增加传输流量。" : "开启自动同步后可用。"}>
        {(control) => (
          <Switch
            {...control}
            disabled={!sync}
            checked={sync && attachments}
            onCheckedChange={(attachments) => setValues({ ...values, attachments })}
          />
        )}
      </SettingsRow>
      <StatusBar
        className="border-t bg-transparent px-0 pb-0"
        actions={
          !online &&
          changed && (
            <>
              <Button size="sm" variant="ghost" onClick={() => setValues(saved)}>
                撤销修改
              </Button>
              <Button size="sm" onClick={() => setOnline(true)}>
                重试保存
              </Button>
            </>
          )
        }
      >
        {online ? (
          changed ? (
            "正在保存"
          ) : (
            "已自动保存"
          )
        ) : changed ? (
          <span className="text-destructive">连接中断，修改尚未保存</span>
        ) : (
          "模拟离线，调整任一设置可试用恢复操作。"
        )}
      </StatusBar>
    </SettingsSection>
  );
};
