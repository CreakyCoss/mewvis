import { useState } from "react";
import { SegmentedControl } from "design-system/components/segmented-control";
import { FieldGroup, FormField } from "design-system/components/ui/field";
import { Input } from "design-system/components/ui/input";
import { NativeSelect } from "design-system/components/ui/native-select";

export const Example = () => {
  const [orientation, setOrientation] = useState<"vertical" | "horizontal" | "responsive">("responsive");
  return (
    <div className="grid w-full justify-items-start gap-inset">
      <SegmentedControl
        label="字段布局"
        size="sm"
        value={orientation}
        onChange={setOrientation}
        options={{ vertical: "垂直", horizontal: "水平", responsive: "自适应" }}
      />
      <FieldGroup>
        <FormField orientation={orientation} label="工作区名称" description="同时显示在侧栏和邀请链接中。">
          {(control) => <Input {...control} defaultValue="产品设计" />}
        </FormField>
        <FormField orientation={orientation} label="默认语言">
          {(control) => (
            <NativeSelect {...control} className="w-full">
              <option>简体中文</option>
              <option>English</option>
            </NativeSelect>
          )}
        </FormField>
      </FieldGroup>
    </div>
  );
};
