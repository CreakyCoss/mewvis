import { useId, useState } from "react";
import { CalendarDays } from "lucide-react";
import { zhCN } from "react-day-picker/locale";
import { Button } from "design-system/components/ui/button";
import { Calendar } from "design-system/components/ui/calendar";
import { Checkbox } from "design-system/components/ui/checkbox";
import {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxItem,
  ComboboxList,
  ComboboxEmpty,
} from "design-system/components/ui/combobox";
import { Field, FieldDescription, FieldError, FieldLabel } from "design-system/components/ui/field";
import { Input } from "design-system/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "design-system/components/ui/input-group";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "design-system/components/ui/input-otp";
import { Label } from "design-system/components/ui/label";
import { NativeSelect, NativeSelectOption } from "design-system/components/ui/native-select";
import { Popover, PopoverContent, PopoverTrigger } from "design-system/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "design-system/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "design-system/components/ui/select";
import { Slider } from "design-system/components/ui/slider";
import { Switch } from "design-system/components/ui/switch";
import { Textarea } from "design-system/components/ui/textarea";

function ValidatedField() {
  const id = useId();
  const [text, setText] = useState("");
  const invalid = !text.trim();
  return (
    <Field data-invalid={invalid}>
      <FieldLabel htmlFor={id}>笔记标题</FieldLabel>
      <Input
        id={id}
        placeholder="输入标题消除错误"
        aria-invalid={invalid}
        aria-describedby={id + "-hint"}
        required
        value={text}
        maxLength={24}
        onChange={(event) => setText(event.target.value)}
      />
      {invalid ? (
        <FieldError id={id + "-hint"}>标题不能为空</FieldError>
      ) : (
        <FieldDescription id={id + "-hint"}>{text.length} / 24</FieldDescription>
      )}
    </Field>
  );
}

function LabeledSwitch() {
  const id = useId();
  return (
    <div className="flex items-center gap-3">
      <Switch id={id} />
      <Label htmlFor={id} className="cursor-pointer">
        点击标签置顶笔记
      </Label>
    </div>
  );
}

function Scale() {
  const [zoom, setZoom] = useState(80);
  return (
    <div className="grid w-full gap-4 px-1">
      <div className="flex justify-between text-label">
        缩放<output className="tabular-nums text-primary">{zoom}%</output>
      </div>
      <Slider
        aria-label="缩放比例"
        value={[zoom]}
        onValueChange={([value]) => setZoom(value ?? 80)}
        min={25}
        max={150}
        step={5}
      />
    </div>
  );
}

export function PickDate({ compact = false }: { compact?: boolean }) {
  const [date, setDate] = useState<Date>();
  const [open, setOpen] = useState(false);
  const label = date ? date.toLocaleDateString("zh-CN", { dateStyle: "long" }) : "选择日期";
  const calendar = (
    <Calendar
      locale={zhCN}
      mode="single"
      selected={date}
      onSelect={(next) => {
        setDate(next);
        setOpen(false);
      }}
      className="rounded-panel bg-card [--cell-size:clamp(26px,13cqw,40px)] p-2"
    />
  );
  if (compact) {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline">
            <CalendarDays aria-hidden />
            {label}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className="w-[min(296px,calc(100vw-24px))] p-0 [container-type:inline-size]"
          collisionPadding={8}
        >
          {calendar}
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <div className="grid justify-items-center gap-2">
      {calendar}
      <output className="text-caption text-muted-foreground">{label}</output>
    </div>
  );
}

export const forms = {
  input: (
    <div className="grid w-full gap-2.5">
      <Input aria-label="新建笔记名称" placeholder="输入笔记名称" />
      <Input aria-label="禁用输入框" disabled defaultValue="不可编辑" />
    </div>
  ),
  textarea: <Textarea aria-label="笔记摘要" placeholder="给这段旅程加几句注解…" rows={3} maxLength={200} />,
  "input-group": (
    <InputGroup>
      <InputGroupAddon>https://</InputGroupAddon>
      <InputGroupInput aria-label="域名" placeholder="example.com" />
    </InputGroup>
  ),
  field: <ValidatedField />,
  label: <LabeledSwitch />,
  checkbox: (
    <div className="grid gap-3">
      <Label>
        <Checkbox defaultChecked /> 包含笔记正文
      </Label>
      <Label>
        <Checkbox /> 包含附件
      </Label>
      <Label>
        <Checkbox disabled /> 包含历史记录
      </Label>
    </div>
  ),
  "radio-group": (
    <RadioGroup defaultValue="private" aria-label="可见范围">
      <Label>
        <RadioGroupItem value="private" /> 仅自己
      </Label>
      <Label>
        <RadioGroupItem value="team" /> 团队成员
      </Label>
    </RadioGroup>
  ),
  switch: (
    <Label className="flex-wrap">
      <Switch defaultChecked /> 自动保存
    </Label>
  ),
  slider: <Scale />,
  select: (
    <Select defaultValue="time">
      <SelectTrigger className="w-full" aria-label="笔记排序">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="time">最近更新</SelectItem>
        <SelectItem value="name">标题顺序</SelectItem>
        <SelectItem value="count">笔记数量</SelectItem>
      </SelectContent>
    </Select>
  ),
  "native-select": (
    <NativeSelect aria-label="界面语言">
      <NativeSelectOption value="zh">简体中文</NativeSelectOption>
      <NativeSelectOption value="en">English</NativeSelectOption>
      <NativeSelectOption value="ja">日本語</NativeSelectOption>
    </NativeSelect>
  ),
  combobox: (
    <Combobox items={["行程笔记", "摄影素材", "灵感收集", "文档归档", "装备清单"]}>
      <ComboboxInput aria-label="搜索分类" placeholder="输入关键词选择分类" showClear className="w-full" />
      <ComboboxContent>
        <ComboboxEmpty>找不到这个分类</ComboboxEmpty>
        <ComboboxList>
          {(item: string) => (
            <ComboboxItem key={item} value={item}>
              {item}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  ),
  "input-otp": (
    <InputOTP
      maxLength={4}
      aria-label="四位验证码"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      pushPasswordManagerStrategy="none"
    >
      <InputOTPGroup>
        {[0, 1, 2, 3].map((i) => (
          <InputOTPSlot key={i} index={i} />
        ))}
      </InputOTPGroup>
    </InputOTP>
  ),
  calendar: <PickDate />,
};
