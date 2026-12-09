import type { ComponentProps } from "react";
import {
  validateDesignDocument,
  type BoardDesignDocument,
  type StoryDesignDocument,
} from "../game-design/document";
import { CardEditor, type CardEditorProps } from "./tools/cards/CardEditor";
import { BoardEditor } from "./tools/map/BoardEditor";
import { CharactersView, NodesView, VariablesView } from "./tools/story";
import "./tools/map/styles.css";

type BoardEditorProps = { document: BoardDesignDocument } & Omit<
  ComponentProps<typeof BoardEditor>,
  "model" | "issues"
>;
type StoryEditorProps = {
  document: StoryDesignDocument;
  section: "characters" | "nodes" | "variables";
} & Omit<ComponentProps<typeof NodesView>, "model" | "issues">;

export function GameEditor(
  props: BoardEditorProps | StoryEditorProps | CardEditorProps,
) {
  if ("cardView" in props) return <CardEditor {...props} />;
  if ("section" in props) {
    const { document, section, update, setError, ...nodes } = props;
    const model = document.model;
    switch (section) {
      case "characters":
        return (
          <CharactersView model={model} update={update} setError={setError} />
        );
      case "variables":
        return (
          <VariablesView model={model} update={update} setError={setError} />
        );
      case "nodes":
        return (
          <NodesView
            model={model}
            issues={validateDesignDocument(document)}
            update={update}
            setError={setError}
            {...nodes}
          />
        );
    }
  }
  const { document, ...controls } = props;
  return (
    <BoardEditor
      model={document.model}
      issues={validateDesignDocument(document)}
      {...controls}
    />
  );
}
