import { useId } from "react";
import { RadioGroup, RadioGroupItem } from "./radio-group";
import { Button } from "./button";

type QuestionnaireProps = {
  question: string;
  options: readonly { value: string; label: string }[];
  value: string;
  onValueChange: (value: string) => void;
  onAnswer: (value: string) => void;
  onSkip?: () => void;
  pending?: boolean;
};

export function Questionnaire({
  question,
  options,
  value,
  onValueChange,
  onAnswer,
  onSkip,
  pending = false,
}: QuestionnaireProps) {
  const title = useId();
  return (
    <div data-slot="questionnaire" className="grid w-full min-w-0 grid-cols-1 gap-2 text-label">
      <div id={title} className="font-medium wrap-anywhere">
        {question}
      </div>
      <RadioGroup
        className="gap-1"
        aria-labelledby={title}
        value={value}
        onValueChange={onValueChange}
        disabled={pending}
      >
        {options.map((item) => (
          <label
            key={item.value}
            className="app-touch-target flex min-h-8 cursor-pointer items-center gap-2 rounded-control px-2 hover:bg-muted"
          >
            <RadioGroupItem value={item.value} />
            <span className="min-w-0 wrap-anywhere">{item.label}</span>
          </label>
        ))}
      </RadioGroup>
      <div className="flex flex-wrap justify-end gap-2">
        {onSkip && (
          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={onSkip}>
            跳过
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          loading={pending}
          disabled={!options.some((item) => item.value === value)}
          onClick={() => onAnswer(value)}
        >
          提交回答
        </Button>
      </div>
    </div>
  );
}
