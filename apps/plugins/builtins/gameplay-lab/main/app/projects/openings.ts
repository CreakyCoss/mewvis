import type {
  InputValues,
  TemplateManifest,
  Opening,
} from "../../templates/contracts";

export type Selection = {
  index: number;
  custom?: InputValues;
  previous?: InputValues;
};

export function versions(item: TemplateManifest): Opening[] {
  return item.openings?.length
    ? item.openings
    : [
        {
          id: "standard",
          title: "标准玩法",
          summary: item.summary,
          hint: "",
          inputs: {},
        },
      ];
}
export function valuesFor(item: TemplateManifest, index: number): InputValues {
  const version = versions(item)[index] ?? versions(item)[0];
  return Object.fromEntries(
    item.inputs.map((f) => [f.id, version.inputs[f.id] ?? f.default]),
  );
}
export function opening(
  item: TemplateManifest,
  choice: Selection = { index: 0 },
) {
  const version = versions(item)[choice.index] ?? versions(item)[0];
  const inputs = choice.custom ?? valuesFor(item, choice.index);
  return {
    inputs,
    label: choice.custom ? "自定义开局" : version.title,
    key: JSON.stringify([item.id, item.version, inputs]),
  };
}
