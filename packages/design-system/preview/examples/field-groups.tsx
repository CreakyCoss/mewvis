import { useId } from "react";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
  FieldTitle,
} from "design-system/components/ui/field";
import { Checkbox } from "design-system/components/ui/checkbox";
import { Switch } from "design-system/components/ui/switch";

export const Example = () => {
  const id = useId();
  return (
    <FieldGroup>
      <FieldSet>
        <FieldLegend>通知内容</FieldLegend>
        <FieldDescription>可分别选择希望收到的工作区提醒。</FieldDescription>
        {["有人提及我", "收到新的评论", "共享文档有更新"].map((name, i) => (
          <Field orientation="horizontal" key={name}>
            <Checkbox id={id + i} defaultChecked={i < 2} />
            <FieldLabel htmlFor={id + i}>{name}</FieldLabel>
          </Field>
        ))}
      </FieldSet>
      <FieldSeparator />
      <Field orientation="horizontal">
        <FieldContent>
          <FieldTitle>
            <FieldLabel htmlFor={id + "-digest"}>每日摘要</FieldLabel>
          </FieldTitle>
          <FieldDescription id={id + "-hint"}>每天上午汇总前一天的未读通知。</FieldDescription>
        </FieldContent>
        <span className="grid min-w-(--touch-target) place-items-center">
          <Switch id={id + "-digest"} aria-describedby={id + "-hint"} />
        </span>
      </Field>
    </FieldGroup>
  );
};
