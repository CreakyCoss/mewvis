import { useId } from "react";
import { Label } from "design-system/components/ui/label";
import { Switch } from "design-system/components/ui/switch";

export const Example = () => {
  const id = useId();
  return (
    <div className="flex items-center gap-3">
      <Switch id={id} />
      <Label htmlFor={id} className="cursor-pointer">
        置顶笔记
      </Label>
    </div>
  );
};
