import { FormField, FieldGroup } from "design-system/components/ui/field";
import { InputGroup, InputGroupInput, InputGroupAddon } from "design-system/components/ui/input-group";

export const Example = () => (
  <FieldGroup>
    <FormField label="服务地址">
      {(control) => (
        <InputGroup>
          <InputGroupAddon>https://</InputGroupAddon>
          <InputGroupInput {...control} placeholder="example.com" defaultValue="api.example.com" />
          <InputGroupAddon align="inline-end">/v1</InputGroupAddon>
        </InputGroup>
      )}
    </FormField>
    <FormField label="超时时间">
      {(control) => (
        <InputGroup>
          <InputGroupInput {...control} type="number" min={1} defaultValue={60} />
          <InputGroupAddon align="inline-end">秒</InputGroupAddon>
        </InputGroup>
      )}
    </FormField>
  </FieldGroup>
);
