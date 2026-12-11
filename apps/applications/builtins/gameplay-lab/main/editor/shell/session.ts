import { useState } from "react";
import type { ComponentRegistry } from "../core/components/registry";
import type { DragItem, NodeDrop } from "../core/components/types";
import type { EditorConfig, SceneTemplate } from "../core/definition";
import { addNode, editNode, moveNode, removeNode } from "../core/scene/edit";
import {
  descendants,
  type NumberAttribute,
  type Scene,
  type SceneNode,
} from "../core/scene/model";
import type { RegisteredEditor } from "../editors/registry";

interface Revision {
  scene: Scene;
  selected: string;
}

interface Session {
  editor: RegisteredEditor;
  documentRevision: number;
  templateId?: string;
  current: Revision;
  past: Revision[];
  future: Revision[];
  message: string;
}

function startSession(
  editor: RegisteredEditor,
  scene: Scene,
  documentRevision: number,
  templateId?: string,
): Session {
  const { components, behaviors } = editor.config;
  const node = descendants(scene.root).find(
    (item) =>
      components.components[item.type]?.preview ||
      item.behaviors.some((rule) => behaviors.events[rule.event.type]?.control),
  );
  return {
    editor,
    documentRevision,
    templateId,
    current: { scene, selected: node?.id ?? scene.root.id },
    past: [],
    future: [],
    message: "",
  };
}

function templateScene(config: EditorConfig, template?: SceneTemplate) {
  return template?.create(config) ?? config.createScene("空白场景");
}

type EditResult = { selected: string } | { message: string };

export function useEditorSession(editor: RegisteredEditor) {
  const [session, setSession] = useState(() => {
    const template = editor.config.templates[0];
    return startSession(
      editor,
      templateScene(editor.config, template),
      0,
      template?.id ?? "",
    );
  });

  function openScene(nextEditor: RegisteredEditor, scene: Scene) {
    setSession((state) =>
      startSession(nextEditor, scene, state.documentRevision + 1),
    );
  }

  function loadTemplate(template?: SceneTemplate) {
    const { editor } = session;
    const scene = templateScene(editor.config, template);
    setSession((state) =>
      startSession(
        editor,
        scene,
        state.documentRevision + 1,
        template?.id ?? "",
      ),
    );
  }

  function select(id: string) {
    setSession((state) => ({
      ...state,
      current: { ...state.current, selected: id },
      message: "",
    }));
  }

  function apply(
    edit: (
      scene: Scene,
      selected: string,
      registry: ComponentRegistry,
    ) => EditResult | undefined,
  ) {
    setSession((state) => {
      const scene = structuredClone(state.current.scene);
      const result = edit(
        scene,
        state.current.selected,
        state.editor.config.components,
      );
      if (!result) return state;
      if ("message" in result) return { ...state, message: result.message };
      return {
        ...state,
        current: { scene, selected: result.selected },
        past: [...state.past, state.current].slice(-50),
        future: [],
        message: "",
      };
    });
  }

  function add(type: string, target?: NodeDrop) {
    const id = crypto.randomUUID();
    apply((scene, selected, registry) => {
      const added = addNode(scene, selected, type, registry, target, id);
      return added
        ? { selected: added }
        : {
            message: "请将组件放到兼容的画布位置，或先在场景树中选中它的容器。",
          };
    });
  }

  function drop(item: DragItem, target: NodeDrop) {
    if ("type" in item) return add(item.type, target);
    apply((scene, _selected, registry) =>
      moveNode(scene, item.id, registry, target)
        ? { selected: item.id }
        : { message: "这个节点无法移动到该位置。" },
    );
  }

  function change(edit: (node: SceneNode) => void) {
    const id = session.current.selected;
    apply((scene) => {
      if (editNode(scene, id, edit)) return { selected: id };
    });
  }

  function changeAttributes(edit: (attributes: NumberAttribute[]) => void) {
    apply((scene, selected) => {
      edit(scene.attributes);
      return { selected };
    });
  }

  function remove() {
    apply((scene, selected) => {
      const parent = removeNode(scene, selected);
      if (parent) return { selected: parent };
    });
  }

  function undo() {
    setSession((state) => {
      const previous = state.past.at(-1);
      if (!previous) return state;
      return {
        ...state,
        current: previous,
        past: state.past.slice(0, -1),
        future: [state.current, ...state.future],
        message: "",
      };
    });
  }

  function redo() {
    setSession((state) => {
      const next = state.future[0];
      if (!next) return state;
      return {
        ...state,
        current: next,
        past: [...state.past, state.current],
        future: state.future.slice(1),
        message: "",
      };
    });
  }

  return {
    ...session,
    openScene,
    loadTemplate,
    select,
    add,
    drop,
    change,
    changeAttributes,
    remove,
    undo,
    redo,
  };
}
