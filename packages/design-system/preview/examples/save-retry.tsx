import { useState } from "react";
import { FormActions, FormFields } from "design-system/components/form";
import { FormField } from "design-system/components/ui/field";
import { Input } from "design-system/components/ui/input";
import { Switch } from "design-system/components/ui/switch";
import { Textarea } from "design-system/components/ui/textarea";
import { useForm } from "design-system/hooks/use-form";

export const Example = () => {
  const [fail, setFail] = useState(true);
  const { values, errors, error, setValue, reset, dirty, formProps } = useForm({
    initialValues: { title: "研发周报", summary: "本周的进展、决策和待办。" },
    validate: ({ title }) => (title.trim() ? {} : { title: "请填写标题" }),
    onSubmit: async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (fail) {
        setFail(false);
        return { error: "连接中断，草稿已保留" };
      }
    },
  });
  const actions = { ...formProps, submitDisabled: !dirty };
  return (
    <div role="form" aria-label="编辑文档" aria-busy={formProps.pending} className="grid w-full gap-group">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-body font-semibold">文档信息</h3>
        <label className="flex items-center gap-2 text-caption text-muted-foreground">
          <Switch checked={fail} onCheckedChange={setFail} disabled={formProps.pending} />
          模拟下次保存失败
        </label>
      </div>
      <FormFields {...actions}>
        <FormField label="标题" required error={errors.title}>
          {(control) => (
            <Input
              {...control}
              required
              value={values.title}
              onChange={(event) => setValue("title", event.target.value)}
            />
          )}
        </FormField>
        <FormField label="摘要" extra={values.summary.length + " / 140"}>
          {(control) => (
            <Textarea
              {...control}
              maxLength={140}
              value={values.summary}
              onChange={(event) => setValue("summary", event.target.value)}
            />
          )}
        </FormField>
      </FormFields>
      <div className="border-t">
        <FormActions
          {...actions}
          onCancel={reset}
          cancelDisabled={!dirty}
          submitLabel={error ? "重试" : "保存"}
          status={
            formProps.pending ? (
              "正在保存"
            ) : error ? (
              <span className="text-error">{error}</span>
            ) : dirty ? (
              "有未保存的修改"
            ) : (
              "已保存"
            )
          }
        />
      </div>
    </div>
  );
};
