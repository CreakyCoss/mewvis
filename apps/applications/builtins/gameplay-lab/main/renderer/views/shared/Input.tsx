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
  return (
    <label className="gs-field">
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
            pending(e.target.value);
            setError("");
          }}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={() => {
            composing.current = false;
          }}
          onBlur={() => {
            flush(true);
            host.endGroup(group);
          }}
          onKeyDown={(e) => {
            if (composing.current || e.nativeEvent.isComposing) return;
            if (e.key === "Enter" && (!multiline || e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              if (flush() === "settled") e.currentTarget.blur();
            }
            if (e.key === "Escape") {
              pending();
              setError("");
              host.endGroup(group);
            }
          }}
        />
      )}
      {help && <small>{help}</small>}
      {error && <small role="alert">{error}，按 Esc 恢复。</small>}
    </label>
  );
}
