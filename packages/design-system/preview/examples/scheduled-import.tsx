import { useState } from "react";
import { DatePicker } from "design-system/components/date-picker";
import { TimePicker } from "design-system/components/time-picker";
import { FileUpload } from "design-system/components/file-upload";
import { Form } from "design-system/components/form";
import { FormField } from "design-system/components/ui/field";
import { useForm, type FormErrors } from "design-system/hooks/use-form";

type ImportDraft = { day: Date | undefined; time: string; file: File | undefined };

export const Example = () => {
  const [scheduled, setScheduled] = useState(false);
  const { values, errors, formProps, setValue, dirty } = useForm<ImportDraft>({
    initialValues: { day: undefined, time: "", file: undefined },
    validate: ({ day, time, file }) => {
      const errors: FormErrors<ImportDraft> = {};
      if (!day) errors.day = "请选择导入日期";
      if (!time) errors.time = "请选择导入时段";
      if (!file) errors.file = "请先选择文档";
      return errors;
    },
    onSubmit: () => setScheduled(true),
  });
  return (
    <Form
      {...formProps}
      label="定时导入"
      className="w-full"
      bodyClassName="px-0 pt-0"
      submitLabel="安排导入"
      submitDisabled={scheduled && !dirty}
      status={scheduled && !dirty ? "已安排模拟导入" : "文件仅留在本地"}
    >
      <FormField label="导入日期" error={errors.day}>
        {(control) => (
          <DatePicker {...control} label="导入日期" value={values.day} onChange={(value) => setValue("day", value)} />
        )}
      </FormField>
      <FormField label="导入时段" error={errors.time}>
        {(control) => (
          <TimePicker
            {...control}
            className="w-full"
            label="导入时段"
            min="08:00"
            max="18:00"
            value={values.time}
            onChange={(time) => setValue("time", time)}
          />
        )}
      </FormField>
      <FormField label="待导入文档" error={errors.file}>
        {(control) => (
          <FileUpload
            {...control}
            accept=".md,.txt"
            maxSize={5 * 1024 * 1024}
            label={values.file?.name ?? "选择文档"}
            onFiles={(files) => setValue("file", files[0])}
          />
        )}
      </FormField>
    </Form>
  );
};
