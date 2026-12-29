import { Form } from "design-system/components/form";
import { FormField } from "design-system/components/ui/field";
import { Input } from "design-system/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "design-system/components/ui/input-group";
import { NativeSelect } from "design-system/components/ui/native-select";
import { Switch } from "design-system/components/ui/switch";
import { useForm, type FormErrors } from "design-system/hooks/use-form";

const initialValues = { name: "Atlas Pro", role: "长文分析", active: true, context: "512", output: "32" };
type Model = typeof initialValues;

const validate = ({ name, context, output }: Model) => {
  const errors: FormErrors<Model> = {};
  const limit = Number(context);
  const length = Number(output);
  if (!name.trim()) errors.name = "请填写显示名称";
  if (!Number.isInteger(limit) || limit < 2 || limit > 1024) errors.context = "请输入 2 到 1024 之间的整数";
  if (!Number.isInteger(length) || length < 1 || length > 128) errors.output = "请输入 1 到 128 之间的整数";
  else if (!errors.context && length >= limit) errors.output = "输出上限需小于上下文长度";
  return errors;
};

export const Example = () => {
  const { values, errors, setValue, dirty, reset, formProps } = useForm({
    initialValues,
    validate,
    onSubmit: async () => {
      await new Promise((resolve) => setTimeout(resolve, 450));
    },
  });
  const max = Math.max(1, Math.min(128, Number(values.context) - 1));
  return (
    <Form
      {...formProps}
      label="编辑模型"
      className="@container/editor w-full"
      bodyClassName="px-0"
      header={
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-[18px] font-semibold">编辑模型</h3>
            <p className="mt-0.5 text-caption text-muted-foreground">atlas-pro-v3</p>
          </div>
          <span
            className={
              "flex items-center gap-1.5 text-caption " + (values.active ? "text-success" : "text-muted-foreground")
            }
          >
            <span className="size-1.5 rounded-full bg-current" />
            {values.active ? "已启用" : "已停用"}
          </span>
        </div>
      }
      submitLabel="保存修改"
      submitDisabled={!dirty}
      onCancel={reset}
      cancelDisabled={!dirty}
      status={
        formProps.pending
          ? "正在保存"
          : Object.keys(errors).length
            ? "请检查标记的字段"
            : dirty
              ? "有未保存的修改"
              : "已保存"
      }
    >
      <FormField
        label="显示名称"
        required
        error={errors.name}
        extra={values.name.length + " / 26"}
        description="用于模型选择器，不改变请求时的模型标识。"
      >
        {(control) => (
          <Input
            {...control}
            required
            maxLength={26}
            value={values.name}
            onChange={(event) => setValue("name", event.target.value)}
          />
        )}
      </FormField>
      <div className="grid grid-cols-1 gap-group @min-[24rem]/editor:grid-cols-2">
        <FormField label="主要用途">
          {(control) => (
            <NativeSelect
              {...control}
              className="w-full"
              value={values.role}
              onChange={(event) => setValue("role", event.target.value)}
            >
              {["文本对话", "图像理解", "代码生成", "长文分析"].map((role) => (
                <option key={role}>{role}</option>
              ))}
            </NativeSelect>
          )}
        </FormField>
        <FormField label="允许使用">
          {(control) => (
            <div className="flex min-h-control items-center justify-between gap-2 pointer-coarse:min-h-(--touch-target)">
              <span className="text-caption text-muted-foreground">
                {values.active ? "在选择器中显示" : "从选择器隐藏"}
              </span>
              <span className="grid min-w-(--touch-target) place-items-center">
                <Switch {...control} checked={values.active} onCheckedChange={(next) => setValue("active", next)} />
              </span>
            </div>
          )}
        </FormField>
        {(["context", "output"] as const).map((key) => (
          <FormField
            key={key}
            label={key === "context" ? "上下文长度" : "输出上限"}
            error={errors[key]}
            description={key === "context" ? "2–1024 K，含输入与输出" : "1–" + max + " K，为输入预留空间"}
          >
            {(control) => (
              <InputGroup>
                <InputGroupInput
                  {...control}
                  type="number"
                  inputMode="numeric"
                  required
                  min={key === "context" ? 2 : 1}
                  max={key === "context" ? 1024 : max}
                  value={values[key]}
                  onChange={(event) => setValue(key, event.target.value)}
                />
                <InputGroupAddon align="inline-end">K</InputGroupAddon>
              </InputGroup>
            )}
          </FormField>
        ))}
      </div>
    </Form>
  );
};
