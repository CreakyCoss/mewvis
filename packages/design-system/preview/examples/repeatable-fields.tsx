import { Plus, Trash2 } from "lucide-react";
import { useRef } from "react";
import { Form } from "design-system/components/form";
import { Button } from "design-system/components/ui/button";
import { FieldSet, FieldLegend, FieldDescription, FormField } from "design-system/components/ui/field";
import { Input } from "design-system/components/ui/input";
import { useForm } from "design-system/hooks/use-form";

const initialValues = {
  prompts: [
    { id: 1, text: "帮我梳理本周的工作重点" },
    { id: 2, text: "归纳本次会议的待办事项" },
  ],
};
const problems = (rows: typeof initialValues.prompts) =>
  rows.map(({ text }, index) => {
    if (!text.trim()) return "请填写问题，或移除这一项";
    if (rows.slice(0, index).some((row) => row.text.trim() === text.trim())) return "与前面的问题重复";
  });

export const Example = () => {
  const nextId = useRef(3);
  const {
    values: { prompts },
    setValue,
    errors,
    dirty,
    formProps,
    reset,
  } = useForm({
    initialValues,
    isEqual: (a, b) =>
      a.prompts.length === b.prompts.length && a.prompts.every((row, i) => row.text === b.prompts[i]?.text),
    validate: ({ prompts }) => (problems(prompts).some(Boolean) ? { prompts: "请检查示例问题" } : {}),
  });
  const hints = problems(prompts);
  return (
    <Form
      {...formProps}
      label="智能体开场问题"
      className="w-full"
      bodyClassName="px-0 pt-0"
      onCancel={reset}
      cancelDisabled={!dirty}
      submitDisabled={!dirty}
      status={errors.prompts || (dirty ? "有未保存的修改" : "已保存")}
    >
      <FieldSet>
        <FieldLegend>开场问题</FieldLegend>
        <FieldDescription>新建对话时，用户可直接选择其中一个问题。最多 5 项。</FieldDescription>
        {prompts.map((row, index) => (
          <FormField key={row.id} label={"问题 " + (index + 1)} error={errors.prompts ? hints[index] : undefined}>
            {(control) => (
              <div className="flex items-center gap-2">
                <Input
                  {...control}
                  autoFocus={row.id > initialValues.prompts.length}
                  value={row.text}
                  maxLength={80}
                  className="flex-1"
                  onChange={(event) =>
                    setValue(
                      "prompts",
                      prompts.map((item) => (item.id === row.id ? { ...item, text: event.target.value } : item)),
                    )
                  }
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={"移除问题 " + (index + 1)}
                  disabled={prompts.length === 1}
                  onClick={() =>
                    setValue(
                      "prompts",
                      prompts.filter((item) => item.id !== row.id),
                    )
                  }
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            )}
          </FormField>
        ))}
        <Button
          type="button"
          className="self-start"
          variant="outline"
          disabled={prompts.length >= 5}
          onClick={() => setValue("prompts", [...prompts, { id: nextId.current++, text: "" }])}
        >
          <Plus aria-hidden />
          添加问题
        </Button>
      </FieldSet>
    </Form>
  );
};
