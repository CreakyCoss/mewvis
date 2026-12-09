import type { ComponentProps } from "react";
import { cardScoringDesign } from "../../../game-design/gameplays/card-scoring";
import { type CardDesignDocument } from "../../../game-design/document";
import type { ReadinessIssue } from "../../../game-design/shared/contracts";
import { cardScoringModuleEditors } from "../../scenes/card-scoring/composition";
import { CompositionEditor } from "../composition/Editor";
import { CardScoringEditor } from "./CardScoringEditor";
import { DeckWorkbench } from "./DeckWorkbench";

export type CardEditorView =
  "composition" | "decks" | "cards" | "scoring" | `module/${string}`;

export interface CardEditorProps {
  document: CardDesignDocument;
  cardView: CardEditorView;
  focusKey?: string;
  update: ComponentProps<typeof CardScoringEditor>["update"];
  issues: ReadinessIssue[];
  fix(issue: ReadinessIssue): void;
}

export function CardEditor({
  document,
  cardView: view,
  focusKey,
  update,
  issues,
  fix,
}: CardEditorProps) {
  const model = document.model;
  if (view === "composition")
    return (
      <CompositionEditor
        model={model}
        update={update}
        definition={cardScoringDesign}
      />
    );
  const ModuleEditor = cardScoringModuleEditors(model).find(
    (entry) => view === "module/" + entry.id,
  )?.Editor;
  if (ModuleEditor) return <ModuleEditor model={model} update={update} />;
  if (view === "decks")
    return (
      <DeckWorkbench
        model={model}
        update={update}
        initialDeckId={
          focusKey?.startsWith("deck:") ? focusKey.slice(5) : undefined
        }
        issues={issues}
        fix={(path) => {
          const issue = issues.find((value) => value.path === path);
          if (issue) fix(issue);
        }}
      />
    );
  if (view === "cards" || view === "scoring")
    return <CardScoringEditor model={model} tab={view} update={update} />;
  return null;
}
