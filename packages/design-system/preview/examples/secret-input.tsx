import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { FormField } from "design-system/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "design-system/components/ui/input-group";

export const Example = () => {
  const [visible, setVisible] = useState(false);
  return (
    <FormField label="服务密钥" description="仅展示示例值，请勿输入真实密钥。">
      {(control) => (
        <InputGroup>
          <InputGroupInput
            {...control}
            autoComplete="off"
            readOnly
            value="example-7k4x-mewvis"
            type={visible ? "text" : "password"}
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-sm"
              aria-label={visible ? "隐藏密钥" : "显示密钥"}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      )}
    </FormField>
  );
};
