import {
  NativeSelect,
  NativeSelectOption,
} from "design-system/components/ui/native-select";
import { IntegerInput } from "../../../fields/IntegerFields";
import {
  STORY_NUMBER_LIMIT,
  type StoryValue,
  type StoryVariable,
} from "../../../../game-design/gameplays/branching-story/model";
export function ValueInput({
  type,
  value,
  change,
  label,
}: {
  type: StoryVariable["type"];
  value: StoryValue;
  change(value: StoryValue): void;
  label: string;
}) {
  if (type === "boolean")
    return (
      <NativeSelect
        aria-label={label}
        value={String(value)}
        onChange={(event) => change(event.target.value === "true")}
        size="sm"
      >
        <NativeSelectOption value="false">否</NativeSelectOption>
        <NativeSelectOption value="true">是</NativeSelectOption>
      </NativeSelect>
    );
  if (type === "number")
    return (
      <IntegerInput
        label={label}
        min={-STORY_NUMBER_LIMIT}
        max={STORY_NUMBER_LIMIT}
        value={typeof value === "number" ? value : ""}
        change={change}
      />
    );

  return (
    <input
      aria-label={label}
      type="text"
      maxLength={1000}
      value={String(value)}
      onChange={(e) => change(e.target.value)}
    />
  );
}
