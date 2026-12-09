import { useState } from "react";
import {
  parseDesignDocument,
  type StoryDesignDocument,
} from "../../../game-design/document";
import {
  chooseStory,
  newStoryRecord,
} from "../../../game-design/gameplays/branching-story";
import { GamePlayer } from "../../GamePlayer";

export function TemporaryStory({
  document,
  perform,
}: {
  document: StoryDesignDocument;
  perform(action: () => void): void;
}) {
  const [record, setRecord] = useState(() =>
    newStoryRecord("playground", parseDesignDocument(document).model),
  );
  return (
    <GamePlayer
      gameplayId="branching-story"
      record={record}
      decide={(id) => perform(() => setRecord(chooseStory(record, id)))}
    />
  );
}
