import { useRef, useState } from "react";
import { Plus } from "lucide-react";
import { FormDialog } from "design-system/components/form-dialog";
import { Button } from "design-system/components/ui/button";
import { FormField } from "design-system/components/ui/field";
import { Input } from "design-system/components/ui/input";
import { NativeSelect } from "design-system/components/ui/native-select";
import { useForm } from "design-system/hooks/use-form";

const initialValues = { name: "", scope: "个人空间" };

export const Example = () => {
  const [open, setOpen] = useState(false);
  const [names, setNames] = useState(["写作灵感"]);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const { formProps, errors, values, reset, setValue } = useForm({
    initialValues,
    validate: ({ name }) => (name.trim() ? {} : { name: "请填写知识库名称" }),
    onSubmit: async ({ name }) => {
      await new Promise((resolve) => setTimeout(resolve, 450));
      if (names.includes(name.trim())) return { fieldErrors: { name: "知识库名称已存在" } };
      setNames((prev) => [...prev, name.trim()]);
      setOpen(false);
    },
  });
  return (
    <div className="grid justify-items-center gap-3 text-center">
      <Button
        ref={trigger}
        onClick={() => {
          reset(initialValues);
          setOpen(true);
        }}
      >
        <Plus aria-hidden />
        新建知识库
      </Button>
      <output className="text-caption text-muted-foreground wrap-anywhere">
        {names.length > 1 ? "已创建「" + names.at(-1) + "」" : "已有知识库「写作灵感」"}
      </output>
      <FormDialog
        {...formProps}
        open={open}
        title="新建知识库"
        submitLabel="创建"
        pendingLabel="正在创建"
        initialFocusRef={input}
        returnFocusRef={trigger}
        onRequestClose={() => setOpen(false)}
      >
        <FormField label="知识库名称" required error={errors.name} description="名称不能与已有知识库重复。">
          {(control) => (
            <Input
              {...control}
              required
              ref={input}
              value={values.name}
              maxLength={24}
              onChange={(event) => setValue("name", event.target.value)}
            />
          )}
        </FormField>
        <FormField label="所属空间">
          {(control) => (
            <NativeSelect
              {...control}
              className="w-full"
              value={values.scope}
              onChange={(event) => setValue("scope", event.target.value)}
            >
              <option>个人空间</option>
              <option>团队空间</option>
            </NativeSelect>
          )}
        </FormField>
      </FormDialog>
    </div>
  );
};
