import {
  NativeSelect,
  NativeSelectOption,
} from "design-system/components/ui/native-select";
import { Plus } from "lucide-react";
import { uid } from "../../../game-design/shared/utils";
import { ChoiceEditor } from "./components/ChoiceEditor";
import type {
  NarrativeModel,
  StoryNode,
} from "../../../game-design/gameplays/branching-story/model";

export function StoryNodeFields({
  model,
  node,
  update,
  deleteNode,
  linking,
  connect,
}: {
  model: NarrativeModel;
  node: StoryNode;
  update(change: (model: NarrativeModel) => void): void;
  deleteNode(): void;
  linking: string | undefined;
  connect(choiceId: string): void;
}) {
  function patchNode(fields: Partial<StoryNode>) {
    update((m) => {
      const current = m.nodes.find(({ id }) => id === node.id);
      if (current) Object.assign(current, fields);
    });
  }
  return (
    <section
      className="story-node-editor"
      data-content-key={`node:${node.id}`}
      tabIndex={-1}
    >
      <h3>剧情属性</h3>
      <label className="form-field">
        剧情标题
        <input
          aria-label="剧情标题"
          maxLength={300}
          value={node.title}
          onChange={(event) => patchNode({ title: event.target.value })}
        />
      </label>
      <label className="form-field">
        发言人物
        <NativeSelect
          aria-label="发言人物"
          value={node.speaker}
          onChange={(event) => patchNode({ speaker: event.target.value })}
          size="sm"
        >
          <NativeSelectOption value="">旁白</NativeSelectOption>
          {model.characters.map((c) => (
            <NativeSelectOption key={c.id} value={c.id}>
              {c.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
      <label className="form-field">
        剧情正文
        <textarea
          aria-label="剧情正文"
          rows={6}
          maxLength={8000}
          value={node.text}
          onChange={(event) => patchNode({ text: event.target.value })}
        />
      </label>
      <label className="story-checkbox">
        <input
          type="checkbox"
          checked={node.ending}
          onChange={(event) => patchNode({ ending: event.target.checked })}
        />
        这是结局节点
      </label>
      {node.ending && !!node.choices.length && (
        <p className="form-error">
          结局节点仍有选项，请移除选项或取消结局标记。选项不会被自动删除。
        </p>
      )}
      {node.choices.map((c, i) => (
        <ChoiceEditor
          key={c.id}
          choice={c}
          index={i}
          model={model}
          connect={() => connect(c.id)}
          connecting={linking === c.id}
          change={(fn) =>
            update((m) => {
              fn(m.nodes.find((n) => n.id === node.id)!.choices[i]);
            })
          }
          remove={() =>
            update((m) => {
              m.nodes.find((n) => n.id === node.id)!.choices.splice(i, 1);
            })
          }
        />
      ))}
      <div className="settings-actions">
        <button
          className="button"
          disabled={node.ending || node.choices.length >= 20}
          onClick={() =>
            update((m) => {
              m.nodes
                .find((n) => n.id === node.id)!
                .choices.push({
                  id: uid("choice"),
                  label: "",
                  target: "",
                  conditions: [],
                  effects: [],
                });
            })
          }
        >
          <Plus size={14} />
          添加选项
        </button>
        <button className="text-button danger-text" onClick={deleteNode}>
          删除剧情
        </button>
      </div>
    </section>
  );
}
