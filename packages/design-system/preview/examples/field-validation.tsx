import { useId, useState } from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "design-system/components/ui/field";
import { Input } from "design-system/components/ui/input";

export const Example = () => {
  const id = useId();
  const [name, setName] = useState("");
  const error = !name.trim() ? "标题不能为空" : name.length > 24 ? "请将标题缩短至 24 个字以内" : "";
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>笔记标题</FieldLabel>
      <Input
        id={id}
        required
        aria-invalid={!!error}
        aria-describedby={id + "-hint"}
        placeholder="输入笔记标题"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      {error ? (
        <FieldError id={id + "-hint"}>{error}</FieldError>
      ) : (
        <FieldDescription id={id + "-hint"}>{name.length} / 24 个字</FieldDescription>
      )}
    </Field>
  );
};
