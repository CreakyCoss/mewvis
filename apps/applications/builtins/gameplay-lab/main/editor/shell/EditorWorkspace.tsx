import { Box } from "lucide-react";
import { editorForNode } from "../core/components/registry";
import { parentFor } from "../core/scene/edit";
import { descendants, findNode, type SceneNode } from "../core/scene/model";
import { NodeIcon, resolveIcon } from "./NodeIcon";
import { nodeDrag } from "./drag";
import type { useEditorSession } from "./session";
import { Inspector } from "./panels/Inspector";
import { Palette } from "./panels/Palette";
import { SceneTree } from "./panels/SceneTree";

export function EditorWorkspace({
  session,
  view,
}: {
  session: ReturnType<typeof useEditorSession>;
  view?: SceneNode;
}) {
  const {
    editor: { config, rulePresets },
    current: { scene, selected },
    templateId,
    message,
    loadTemplate,
    select,
    add,
    drop,
    change,
    changeAttributes,
    remove,
  } = session;
  const { components: registry, behaviors, templates } = config;
  const selection = findNode(scene, selected) ?? scene.root;
  const editor = view && editorForNode(registry, view);
  const View = editor?.View;
  return (
    <>
      <nav className="preset-bar" aria-label="场景预设">
        <span>场景预设</span>
        {templates.map((template) => (
          <button
            key={template.id}
            type="button"
            className="preset-button"
            aria-pressed={templateId === template.id}
            onClick={() => loadTemplate(template)}
          >
            {template.kind}
          </button>
        ))}
        <button
          type="button"
          className="preset-button"
          aria-pressed={templateId === ""}
          onClick={() => loadTemplate()}
        >
          空白场景
        </button>
      </nav>
      <main className="workspace">
        <aside className="left-pane">
          <section className="tree-pane" aria-label="场景树">
            <header className="panel-heading">
              <h2>场景树</h2>
              <Box size={15} aria-hidden="true" />
            </header>
            <ul className="scene-tree">
              <SceneTree
                registry={registry}
                node={scene.root}
                selected={selected}
                select={select}
              />
            </ul>
          </section>
          <Palette
            scene={scene}
            selected={selected}
            view={view}
            registry={registry}
            add={add}
          />
        </aside>
        <section className="work-area" aria-label="画布">
          <header className="canvas-heading">
            <div>
              <NodeIcon
                definition={
                  registry.components[view?.type ?? registry.rootType]
                }
                props={view?.props}
                size={18}
              />
              <h2>{view?.name ?? "场景画布"}</h2>
            </div>
            {view && editor && (
              <span className="canvas-type">{editor.summary(view)}</span>
            )}
          </header>
          <div className="canvas-frame">
            {View && view ? (
              <View
                key={view.id}
                node={view}
                selected={selected}
                select={select}
                drag={nodeDrag}
                iconFor={(item) =>
                  resolveIcon(registry.components[item.type], item.props)
                }
                drop={(item, position) =>
                  drop(item, { viewId: view.id, position })
                }
              />
            ) : (
              <div className="empty-view">
                <NodeIcon
                  definition={registry.components[registry.rootType]}
                  size={32}
                />
                <h2>搭建你的场景</h2>
                <p>先添加一个场景组件，再摆放内容。</p>
                <div>
                  {Object.values(registry.components).map((component) =>
                    component?.editor &&
                    parentFor(scene, selected, component.type, registry) ? (
                      <button
                        key={component.type}
                        type="button"
                        className="button"
                        onClick={() => add(component.type)}
                      >
                        添加{component.label}
                      </button>
                    ) : null,
                  )}
                </div>
              </div>
            )}
          </div>
          <footer className="canvas-footer" role="status">
            <span>{message || editor?.hint}</span>
            <span>{descendants(scene.root).length} 个节点</span>
          </footer>
        </section>
        <Inspector
          key={selection.id}
          scene={scene}
          node={selection}
          registry={registry}
          behaviors={behaviors}
          rulePresets={rulePresets}
          change={change}
          changeAttributes={changeAttributes}
          remove={remove}
        />
      </main>
    </>
  );
}
