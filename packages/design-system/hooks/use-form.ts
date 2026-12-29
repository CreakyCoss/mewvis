import { useLayoutEffect, useRef, useState } from "react";

export type FormErrors<Values extends object> = Partial<Record<keyof Values, string>>;
type Submission<Values extends object> = void | { error?: string; fieldErrors?: FormErrors<Values> };
type Options<Values extends object> = {
  initialValues: Values;
  validate?: (values: Values) => FormErrors<Values>;
  onSubmit?: (values: Values) => Submission<Values> | Promise<Submission<Values>>;
  /** Override the shallow comparison for nested values or repeatable fields. */
  isEqual?: (a: Values, b: Values) => boolean;
};

function shallowEqual<T extends object>(a: T, b: T) {
  const keys = Object.keys(a) as (keyof T)[];
  return keys.length === Object.keys(b).length && keys.every((key) => Object.is(a[key], b[key]));
}

/** Optional controller for immutable drafts. Form and FormDialog also work with caller-owned state. */
export function useForm<Values extends object>({
  initialValues,
  validate,
  onSubmit,
  isEqual = shallowEqual,
}: Options<Values>) {
  const [saved, setSaved] = useState(initialValues);
  const [values, setValues] = useState(initialValues);
  const [edited, setEdited] = useState<Set<keyof Values>>(() => new Set());
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Submission<Values>>();
  const submitting = useRef(false);
  const fieldsRef = useRef<HTMLFieldSetElement>(null);
  const [invalidAttempt, setInvalidAttempt] = useState(0);
  const validation: FormErrors<Values> = validate?.(values) ?? {};
  const errors: FormErrors<Values> = { ...failure?.fieldErrors };
  for (const key in validation) {
    const message = validation[key];
    if (message && (submitted || edited.has(key))) errors[key] = message;
  }

  // Focus only after an explicit failed submission. Never steal focus while typing.
  useLayoutEffect(() => {
    if (!invalidAttempt) return;
    fieldsRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]:is(input,textarea,select,button,[tabindex]):not(:disabled)')
      ?.focus();
  }, [invalidAttempt]);

  function setValue<K extends keyof Values>(name: K, value: Values[K]) {
    if (submitting.current) return;
    setValues((prev) => ({ ...prev, [name]: value }));
    setEdited((prev) => new Set(prev).add(name));
    setFailure((prev) => {
      if (!prev?.fieldErrors) return;
      const fieldErrors = { ...prev.fieldErrors };
      delete fieldErrors[name];
      return { fieldErrors };
    });
  }

  // A new baseline is installed only on success or an explicit reset to a new record.
  function reset(next: Values = saved) {
    if (submitting.current) return;
    setValues(next);
    setSaved(next);
    setFailure(undefined);
    setEdited(new Set());
    setSubmitted(false);
  }

  async function submit() {
    if (submitting.current) return;
    setSubmitted(true);
    if (Object.values(validation).some(Boolean)) {
      setInvalidAttempt((n) => n + 1);
      return;
    }
    submitting.current = true;
    setPending(true);
    let result: Submission<Values>;
    try {
      result = await onSubmit?.(values);
    } catch (cause) {
      result = { error: cause instanceof Error && cause.message ? cause.message : "保存失败，请重试" };
    } finally {
      submitting.current = false;
      setPending(false);
    }
    if (result?.error || Object.values(result?.fieldErrors ?? {}).some(Boolean)) {
      setFailure(result);
      setInvalidAttempt((n) => n + 1);
    } else reset(values);
  }

  return {
    values,
    errors,
    error: failure?.error,
    dirty: !isEqual(values, saved),
    pending,
    setValue,
    reset,
    submit,
    formProps: { fieldsRef, onSubmit: submit, pending },
  };
}
