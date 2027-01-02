import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  ActiveEditor,
  EditHost,
  EditReceipt,
  EditorProps,
} from "../../contracts";
import { Minus, Plus } from "lucide-react";
import type { Attribute, Scalar } from "../../../editor/protocol";

type Finish = ActiveEditor["finishInput"];
const Scope = createContext<Set<Finish> | null>(null);
export function InputScope({
  activate,
  children,
}: {
  activate: EditorProps["activate"];
  children: ReactNode;
}) {
  const [inputs] = useState(() => new Set<Finish>());
  useLayoutEffect(
    () =>
      activate({
        finishInput() {
          for (const finish of inputs) {
            const result = finish();
            if (result !== "settled") return result;
          }
          return "settled";
        },
      }),
    [inputs, activate],
  );
  return <Scope.Provider value={inputs}>{children}</Scope.Provider>;
}
export function useFinish(fn: Finish) {
  const scope = useContext(Scope);
  const ref = useRef(fn);
  ref.current = fn;
  useLayoutEffect(() => {
    const handler = () => ref.current();
    scope?.add(handler);
    return () => {
      scope?.delete(handler);
    };
  }, [scope]);
}
export function useFinishAll() {
  const scope = useContext(Scope);
  return () => {
    for (const finish of scope ?? []) if (finish() !== "settled") return false;
    return true;
  };
}
export function feedback(r: EditReceipt) {
  if (r.status === "rejected" || r.status === "needsResolution")
    return r.diagnostics.map((d) => d.message).join(" · ");
  if (r.status === "stale") return "内容已变化，请重新确认。";
  return "";
}
type FieldProps = {
  host: EditHost;
  name: string;
  value: Scalar;
  def?: Attribute;
  group: string;
  submit: (value: Scalar) => EditReceipt;
  help?: string;
  disabled?: boolean;
  multiline?: boolean;
  stepper?: boolean;
};
export function Input({
  host,
  name,
  value,
  def,
  group,
  submit,
  help,
  disabled,
  multiline,
  stepper = false,
}: FieldProps) {
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState("");
  const composing = useRef(false),
    ref = useRef<HTMLInputElement | HTMLTextAreaElement>(null),
    current = useRef<string | undefined>(undefined);
  const pending = (next?: string) => {
    current.current = next;
    setDraft(next);
  };
  const number = typeof value === "number";
  const adjust = stepper && number;
  const starting = useRef<number | undefined>(undefined);
  const finishAll = useFinishAll();
  function step(delta: number) {
    if (!number || !finishAll()) return;
    const next = Math.min(
      def?.max ?? Number.MAX_SAFE_INTEGER,
      Math.max(def?.min ?? Number.MIN_SAFE_INTEGER, value + delta),
    );
    if (send(next)) host.endGroup(group);
  }
  function send(v: Scalar) {
    const message = feedback(submit(v));
    setError(message);
    return !message;
  }
  function flush(silent = false): ReturnType<Finish> {
    if (composing.current) return "pending";
    const text = current.current;
    if (text === undefined) return "settled";
    if (
      number &&
      (!text.trim() ||
        !Number.isFinite(Number(text)) ||
        (def?.type === "integer" && !Number.isSafeInteger(Number(text))))
    ) {
      setError(def?.type === "integer" ? "请输入整数" : "请输入有效数字");
    } else if (send(number ? Number(text) : text)) {
      pending();
      return "settled";
    }
    if (!silent) ref.current?.focus();
    return "invalid";
  }
  useFinish(() => flush());
  const Tag = multiline ? "textarea" : "input";
  const Wrapper = adjust ? "div" : "label";
  const Contents = adjust ? "div" : "span";
  return (
    <Wrapper className="gs-field">
      <span>{name}</span>
      {typeof value === "boolean" ? (
        <input
          type="checkbox"
          checked={value}
          disabled={disabled}
          onChange={(e) => send(e.target.checked)}
        />
      ) : def?.type === "enum" ? (
        <select
          value={String(value)}
          disabled={disabled}
          onChange={(e) => send(e.target.value)}
        >
          {def.choices?.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      ) : (
        <Contents className={adjust ? "gs-number-control" : "gs-text-control"}>
          {adjust && (
            <button
              type="button"
              aria-label={"减少" + name}
              disabled={
                disabled || value <= (def?.min ?? Number.MIN_SAFE_INTEGER)
              }
              onClick={() => step(-1)}
            >
              <Minus />
            </button>
          )}
          <Tag
            ref={(node: HTMLInputElement | HTMLTextAreaElement | null) => {
              ref.current = node;
            }}
            value={draft ?? String(value)}
            aria-label={name}
            inputMode={number ? "decimal" : "text"}
            disabled={disabled}
            aria-invalid={!!error}
            onChange={(e) => {
              const raw = e.target.value;
              pending(raw);
              setError("");
              if (adjust && !composing.current && raw.trim()) {
                const n = Number(raw);
                if (
                  Number.isFinite(n) &&
                  (def?.type !== "integer" || Number.isSafeInteger(n)) &&
                  n >= (def?.min ?? -Infinity) &&
                  n <= (def?.max ?? Infinity)
                ) {
                  starting.current ??= value;
                  send(n);
                }
              }
            }}
            onCompositionStart={() => {
              composing.current = true;
            }}
            onCompositionEnd={() => {
              composing.current = false;
            }}
            onBlur={() => {
              if (flush(true) === "settled") {
                starting.current = undefined;
                host.endGroup(group);
              }
            }}
            onKeyDown={(e) => {
              if (composing.current || e.nativeEvent.isComposing) return;
              if (e.key === "Enter" && (!multiline || e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                if (flush() === "settled") e.currentTarget.blur();
              }
              if (e.key === "Escape") {
                if (starting.current !== undefined) send(starting.current);
                starting.current = undefined;
                pending();
                setError("");
                host.endGroup(group);
              }
            }}
          />
          {adjust && (
            <button
              type="button"
              aria-label={"增加" + name}
              disabled={
                disabled || value >= (def?.max ?? Number.MAX_SAFE_INTEGER)
              }
              onClick={() => step(1)}
            >
              <Plus />
            </button>
          )}
        </Contents>
      )}
      {help && <small>{help}</small>}
      {error && <small role="alert">{error}，按 Esc 恢复。</small>}
    </Wrapper>
  );
}
