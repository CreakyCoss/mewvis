import type {
  InputValues,
  TemplateManifest,
  InputSpec,
} from "../../templates/contracts";
import { versions, valuesFor } from "./openings";

type Props = { values: InputValues; set: (value: InputValues) => void };

export function TemplateInput({
  field: f,
  values,
  set,
}: Props & { field: InputSpec }) {
  return (
    <label className="gs-field">
      <span>{f.label}</span>
      {f.type === "enum" ? (
        <select
          aria-label={f.label}
          value={String(values[f.id] ?? f.default)}
          onChange={(e) => set({ ...values, [f.id]: e.target.value })}
        >
          {f.choices?.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      ) : f.type === "boolean" ? (
        <input
          type="checkbox"
          checked={!!(values[f.id] ?? f.default)}
          onChange={(e) => set({ ...values, [f.id]: e.target.checked })}
        />
      ) : (
        <input
          required
          type={f.type === "string" ? "text" : "number"}
          min={f.min}
          max={f.max}
          step={f.type === "integer" ? 1 : "any"}
          value={String(values[f.id] ?? f.default)}
          onChange={(e) =>
            set({
              ...values,
              [f.id]:
                f.type === "string" || !e.target.value
                  ? e.target.value
                  : Number(e.target.value),
            })
          }
        />
      )}
    </label>
  );
}

export function TemplateInputs({
  manifest,
  values,
  set,
}: Props & { manifest: TemplateManifest }) {
  const choices = versions(manifest);
  const selected = choices.findIndex((v) =>
    manifest.inputs.every(
      (f) => (values[f.id] ?? f.default) === (v.inputs[f.id] ?? f.default),
    ),
  );
  return (
    <>
      {choices.length > 1 && (
        <label className="gs-field">
          <span>玩法版本</span>
          <select
            aria-label="玩法版本"
            value={selected}
            onChange={(e) => set(valuesFor(manifest, Number(e.target.value)))}
          >
            {selected < 0 && (
              <option value={-1} disabled>
                自定义开局
              </option>
            )}
            {choices.map((v, i) => (
              <option key={v.id} value={i}>
                {v.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {manifest.inputs.map((field) => (
        <TemplateInput field={field} values={values} set={set} key={field.id} />
      ))}
    </>
  );
}
