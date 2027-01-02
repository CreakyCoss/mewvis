import type { PluginReferenceTarget } from "@mewvis/chat-contracts";
import {
  $applyNodeReplacement,
  type DOMExportOutput,
  type EditorConfig,
  type LexicalNode,
  type NodeKey,
  type SerializedTextNode,
  type Spread,
  TextNode,
} from "lexical";

export type SerializedPluginReferenceNode = Spread<
  {
    target: PluginReferenceTarget;
    name: string;
  },
  SerializedTextNode
>;

// Keep the stable reference separate from the display label.
export class PluginReferenceNode extends TextNode {
  __target: PluginReferenceTarget;
  __name: string;

  $config() {
    return this.config("plugin-reference", { extends: TextNode });
  }

  static clone(node: PluginReferenceNode) {
    return new PluginReferenceNode(node.__target, node.__name, node.__text, node.__key);
  }

  static importJSON(serializedNode: SerializedPluginReferenceNode) {
    return $createPluginReferenceNode(serializedNode.target, serializedNode.name).updateFromJSON(serializedNode);
  }

  constructor(target: PluginReferenceTarget, name: string, text?: string, key?: NodeKey) {
    super(text ?? name, key);
    this.__target = target;
    this.__name = name;
  }

  getTarget() {
    return this.getLatest().__target;
  }

  getName() {
    return this.getLatest().__name;
  }

  exportJSON(): SerializedPluginReferenceNode {
    return {
      ...super.exportJSON(),
      target: this.__target,
      name: this.__name,
    };
  }

  createDOM(config: EditorConfig) {
    const element = super.createDOM(config);
    element.className =
      "inline rounded-md bg-accent px-1.5 py-0.5 font-medium text-primary ring-1 ring-primary/10 box-decoration-clone";
    element.dataset.pluginReference = this.__target.pluginId;
    element.title = this.__name;
    element.spellcheck = false;
    return element;
  }

  exportDOM(): DOMExportOutput {
    const element = document.createElement("span");
    element.dataset.pluginReference = this.__target.pluginId;
    element.textContent = this.__text;
    return { element };
  }

  isTextEntity(): true {
    return true;
  }

  canInsertTextBefore() {
    return false;
  }

  canInsertTextAfter() {
    return false;
  }
}

export const $createPluginReferenceNode = (target: PluginReferenceTarget, name: string) => {
  const node = new PluginReferenceNode(target, name);
  node.setMode("token").toggleDirectionless();
  return $applyNodeReplacement(node);
};

export const $isPluginReferenceNode = (node: LexicalNode | null | undefined): node is PluginReferenceNode =>
  node instanceof PluginReferenceNode;
