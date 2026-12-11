import { SlidersHorizontal, Trash2 } from "lucide-react";
import {
  descendants,
  type NumberAttribute,
  type Scene,
  type SceneNode,
} from "../../core/scene/model";
import { NumberInput } from "./PropertyFields";

export function AttributesPanel({
  scene,
  node,
  change,
  changeAttributes,
}: {
  scene: Scene;
  node: SceneNode;
  change(edit: (draft: SceneNode) => void): void;
  changeAttributes(edit: (draft: NumberAttribute[]) => void): void;
}) {
  const root = node.id === scene.root.id;
  const attached = scene.attributes.filter(({ id }) =>
    Object.hasOwn(node.attributes, id),
  );
  const available = scene.attributes.filter(
    ({ id }) => !Object.hasOwn(node.attributes, id),
  );
  function editAttribute(id: string, edit: (draft: NumberAttribute) => void) {
    changeAttributes((attributes) => {
      const attribute = attributes.find((item) => item.id === id);
      if (attribute) edit(attribute);
    });
  }

  return (
    <section className="behavior-section" aria-label="数值属性">
      <div className="behavior-heading">
        <h3>
          <SlidersHorizontal size={15} /> 数值属性
        </h3>
      </div>
      {root &&
        scene.attributes.map((attribute) => {
          const used = descendants(scene.root).some((item) =>
            Object.hasOwn(item.attributes, attribute.id),
          );
          return (
            <section
              className="behavior-card"
              key={attribute.id}
              aria-label={attribute.label}
            >
              <header>
                <h4>{attribute.label}</h4>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`删除属性 ${attribute.label}`}
                  title={used ? "请先从节点移除此属性" : "删除属性"}
                  disabled={used}
                  onClick={() =>
                    changeAttributes((draft) => {
                      draft.splice(
                        draft.findIndex(({ id }) => id === attribute.id),
                        1,
                      );
                    })
                  }
                >
                  <Trash2 size={14} />
                </button>
              </header>
              <label className="field">
                属性名称
                <input
                  value={attribute.label}
                  maxLength={60}
                  onChange={(event) =>
                    editAttribute(attribute.id, (draft) => {
                      draft.label = event.target.value;
                    })
                  }
                />
              </label>
              {(["min", "max", "initial"] as const).map((key) => {
                const label = {
                  min: "下限",
                  max: "上限",
                  initial: "默认初始值",
                }[key];
                return (
                  <label className="field" key={key}>
                    {label}
                    <NumberInput
                      label={label}
                      value={attribute[key]}
                      min={key === "min" ? -99999 : attribute.min}
                      max={key === "max" ? 99999 : attribute.max}
                      update={(value) =>
                        editAttribute(attribute.id, (draft) => {
                          draft[key] = value;
                          draft.initial = Math.max(
                            draft.min,
                            Math.min(draft.max, draft.initial),
                          );
                        })
                      }
                    />
                  </label>
                );
              })}
            </section>
          );
        })}
      {root ? (
        <button
          type="button"
          className="button"
          onClick={() => {
            const id = crypto.randomUUID();
            changeAttributes((draft) => {
              draft.push({
                id,
                label: "新属性",
                initial: 0,
                min: 0,
                max: 100,
              });
            });
          }}
        >
          定义数值属性
        </button>
      ) : (
        <>
          {attached.map(({ id, label, min, max }) => (
            <div className="attribute-row" key={id}>
              <label className="field">
                {label}
                <NumberInput
                  label={`${label}初始值`}
                  min={min}
                  max={max}
                  value={Math.max(min, Math.min(max, node.attributes[id]))}
                  update={(value) =>
                    change((draft) => {
                      draft.attributes[id] = value;
                    })
                  }
                />
              </label>
              <button
                type="button"
                className="icon-button"
                aria-label={`移除属性 ${label}`}
                title="移除属性"
                onClick={() =>
                  change((draft) => {
                    delete draft.attributes[id];
                  })
                }
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          {available.length > 0 && (
            <label className="field">
              添加已有属性
              <select
                aria-label="添加已有属性"
                value=""
                onChange={(event) => {
                  const attribute = available.find(
                    ({ id }) => id === event.target.value,
                  );
                  if (attribute)
                    change((draft) => {
                      draft.attributes[attribute.id] = attribute.initial;
                    });
                }}
              >
                <option value="">选择属性</option>
                {available.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!attached.length && !available.length && (
            <p className="plain-hint">可在场景根节点定义数值属性。</p>
          )}
        </>
      )}
    </section>
  );
}
