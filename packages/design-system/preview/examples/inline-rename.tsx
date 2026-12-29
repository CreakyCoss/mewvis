import { useState } from "react";
import { InlineEdit } from "design-system/components/inline-edit";

export const Example = () => {
  const [name, setName] = useState("项目手册");
  return (
    <div className="grid min-w-0 gap-2">
      <span className="text-caption text-muted-foreground">文档名称</span>
      <InlineEdit
        label="名称"
        value={name}
        onSave={setName}
        maxLength={40}
        validate={(next) => (next ? undefined : "请填写名称")}
      />
    </div>
  );
};
