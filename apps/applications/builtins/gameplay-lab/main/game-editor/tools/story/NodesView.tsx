import {
  NativeSelect,
  NativeSelectOption,
} from "design-system/components/ui/native-select";
import { Flag, GitBranch, Plus, Trophy } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { Issue } from "../../../game-design/shared/contracts";
import { EditorViewport } from "../../workbench/EditorViewport";
import {
  EditorWorkbench,
  useEditorViewport,
} from "../../workbench/EditorWorkbench";
import {
  useEditHistory,
  type UpdateModel,
} from "../../workbench/use-edit-history";
import {
  newStoryNode,
  type NarrativeModel,
} from "../../../game-design/gameplays/branching-story/model";
import { StoryGraph } from "./StoryGraph";
import { StoryNodeFields } from "./StoryNodeFields";
import { storyGraphLayout } from "./story-graph-layout";

export function NodesView({
  model,
  issues,
  selected,
  setSelected,
  update,
  setError,
  fix,
}: {
  model: NarrativeModel;
  issues: Issue[];
  selected: string;
  setSelected(id: string): void;
  update: UpdateModel<NarrativeModel>;
  setError(message: string): void;
  fix(path: string): void;
}) {
  const history = useEditHistory(model, update);
  const viewport = useEditorViewport();
  const graphRef = useRef<HTMLDivElement>(null);
  const startControl = useRef<HTMLLabelElement>(null);
  const addControl = useRef<HTMLButtonElement>(null);
  const [connection, setConnection] = useState<{
    sourceId: string;
    choiceId: string;
  }>();
  const [notice, setNotice] = useState("");
  const layout = useMemo(() => storyGraphLayout(model), [model]);
  const node =
    model.nodes.find(({ id }) => id === selected) ??
    model.nodes.find(({ id }) => id === model.startNode) ??
    model.nodes[0];
  const linking =
    node?.id === connection?.sourceId
      ? node?.choices.find(({ id }) => id === connection?.choiceId)
      : undefined;

  function addNode() {
    const next = newStoryNode();
    history.edit((draft) => {
      draft.nodes.push(next);
      if (!draft.startNode) draft.startNode = next.id;
    });
    setSelected(next.id);
    setConnection(undefined);
    setNotice("已添加剧情");
  }

  function deleteNode() {
    if (!node) return;
    if (
      model.startNode === node.id ||
      model.nodes.some(
        (other) =>
          other.id !== node.id &&
          other.choices.some(({ target }) => target === node.id),
      )
    ) {
      setError("请先更换起始剧情并解除其他节点指向本剧情的选项，再删除。");
      return;
    }
    history.edit((draft) => {
      draft.nodes = draft.nodes.filter(({ id }) => id !== node.id);
    });
    setSelected("");
    setConnection(undefined);
    setNotice("已删除剧情");
  }

  function selectNode(id: string) {
    if (node && linking) {
      history.edit((draft) => {
        const choice = draft.nodes
          .find((item) => item.id === node.id)
          ?.choices.find(({ id }) => id === linking.id);
        if (choice) choice.target = id;
      });
      setNotice(
        `已连接到${model.nodes.find((item) => item.id === id)?.title || "未命名剧情"}`,
      );
      setConnection(undefined);
      return;
    }
    setConnection(undefined);
    setSelected(id);
    setNotice("");
  }

  function changeHistory(direction: "undo" | "redo") {
    setConnection(undefined);
    history[direction]();
    setNotice(direction === "undo" ? "已撤销" : "已重做");
  }

  function focusIssue(path: string) {
    if (path === "起始剧情") {
      startControl.current?.querySelector("select")?.focus();
    } else if (path === "剧情" || path === "nodes") {
      addControl.current?.focus();
    } else {
      fix(path);
    }
  }

  return (
    <EditorWorkbench
      className="story-workbench"
      title="剧情编辑器"
      history={{
        ...history,
        undo: () => changeHistory("undo"),
        redo: () => changeHistory("redo"),
      }}
      viewport={viewport}
      chooseTool={(pan) => {
        setConnection(undefined);
        viewport.setPan(pan);
      }}
      onEscape={(event) => {
        if (!linking) return;
        event.preventDefault();
        setConnection(undefined);
      }}
      actions={
        <button
          ref={addControl}
          type="button"
          className="button primary"
          disabled={model.nodes.length >= 80}
          onClick={addNode}
        >
          <Plus size={15} aria-hidden="true" />
          添加剧情
        </button>
      }
      outliner={{
        label: "剧情列表",
        title: "剧情顺序",
        detail: `${model.nodes.length} / 80`,
        content: (
          <>
            <label
              ref={startControl}
              className="form-field story-start-control"
              data-content-key="flow:flow"
              tabIndex={-1}
            >
              起始剧情
              <NativeSelect
                aria-label="起始剧情"
                value={model.startNode}
                size="sm"
                onChange={(event) => {
                  const id = event.target.value;
                  setConnection(undefined);
                  history.edit((draft) => {
                    draft.startNode = id;
                  });
                }}
              >
                <NativeSelectOption value="">请选择起始剧情</NativeSelectOption>
                {model.startNode &&
                  !model.nodes.some(({ id }) => id === model.startNode) && (
                    <NativeSelectOption value={model.startNode}>
                      起始剧情已缺失
                    </NativeSelectOption>
                  )}
                {model.nodes.map(({ id, title }) => (
                  <NativeSelectOption key={id} value={id}>
                    {title || "未命名剧情"}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
            <ol className="story-outliner-list">
              {layout.nodes.map(({ node: item, reachable, unresolved }) => {
                const Icon =
                  item.id === model.startNode
                    ? Flag
                    : item.ending
                      ? Trophy
                      : GitBranch;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-current={item.id === node?.id ? "true" : undefined}
                      onClick={() => {
                        selectNode(item.id);
                        graphRef.current
                          ?.querySelector(
                            `[data-story-node="${CSS.escape(item.id)}"]`,
                          )
                          ?.scrollIntoView({
                            block: "nearest",
                            inline: "nearest",
                          });
                      }}
                    >
                      <Icon size={15} aria-hidden="true" />
                      <span>
                        <strong>{item.title || "未命名剧情"}</strong>
                        <small>
                          {!reachable
                            ? "未接入"
                            : item.ending
                              ? "结局"
                              : item.id === model.startNode
                                ? "起点"
                                : `${item.choices.length} 个选项`}
                          {unresolved ? ` · ${unresolved} 个未连接` : ""}
                        </small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </>
        ),
      }}
      canvas={{
        label: "剧情关系图",
        title: "剧情关系图",
        detail: "从起点向右展开",
        content: (
          <>
            <EditorViewport
              width={layout.width}
              height={layout.height}
              label="剧情画布"
              align="start"
              zoom={viewport.zoom}
              pan={viewport.pan}
              setFit={viewport.setFit}
            >
              {(scale) => (
                <StoryGraph
                  layout={layout}
                  startNode={model.startNode}
                  selectedId={node?.id ?? ""}
                  linking={!!linking}
                  pan={viewport.pan}
                  scale={scale}
                  graphRef={graphRef}
                  select={selectNode}
                />
              )}
            </EditorViewport>
            <div className="story-canvas-status">
              <p className="hint" role="status">
                {linking
                  ? `选择「${linking.label || "未命名选项"}」要跳转的剧情。`
                  : notice ||
                    "点击节点查看属性，选项可以直接连接到图上的节点。"}
              </p>
              {linking && (
                <button
                  className="text-button"
                  type="button"
                  onClick={() => setConnection(undefined)}
                >
                  取消连接
                </button>
              )}
            </div>
          </>
        ),
      }}
      inspector={{
        label: "剧情属性",
        title: "检查器",
        content: node ? (
          <StoryNodeFields
            model={model}
            node={node}
            update={(change) => {
              setConnection(undefined);
              setNotice("");
              history.edit(change);
            }}
            deleteNode={deleteNode}
            linking={linking?.id}
            connect={(choiceId) => {
              viewport.setPan(false);
              setConnection(
                linking?.id === choiceId
                  ? undefined
                  : { sourceId: node.id, choiceId },
              );
            }}
          />
        ) : (
          <p className="hint">添加剧情后可以编辑标题、正文和选项。</p>
        ),
      }}
      issues={issues}
      onIssue={focusIssue}
      selection={node?.title || (node ? "未命名剧情" : "未选中剧情")}
    />
  );
}
