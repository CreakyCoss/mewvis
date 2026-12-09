import { Play } from "lucide-react";
import { useState } from "react";
import type {
  BoardModel,
  BoardTile,
} from "../../../game-design/gameplays/board-economy/model";
import { previewBoardRent } from "../../../game-design/gameplays/board-economy/runtime";

export function BoardRentPreview({
  model,
  tile,
  ready,
}: {
  model: BoardModel;
  tile: BoardTile | undefined;
  ready: boolean;
}) {
  const [preview, setPreview] = useState<{
    model: BoardModel;
    tileId: string;
    result: ReturnType<typeof previewBoardRent>;
  }>();
  if (tile?.type !== "property")
    return <p className="hint">选择一处地产查看租金结算。</p>;
  const result =
    preview?.model === model && preview.tileId === tile.id
      ? preview.result
      : undefined;
  return (
    <div className="economy-rent-preview">
      <h2>落地试算</h2>
      <p>
        <strong>{tile.name}</strong> · {model.rules.players[0]}持有，
        {model.rules.players[1]}落地
      </p>
      <p className="hint">双方从初始资金开始，只结算此次落地。</p>
      <div className="economy-edit-field-pair">
        {model.rules.players.map((name, index) => (
          <div className="economy-rent-balance" key={index}>
            <span>
              {name}
              {result ? "结算后余额" : "初始资金"}
            </span>
            <strong>
              {(
                result?.players[index].cash ?? model.rules.initialCash
              ).toLocaleString("zh-CN")}
            </strong>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="button primary"
        disabled={!ready}
        onClick={() =>
          setPreview({
            model,
            tileId: tile.id,
            result: previewBoardRent(model, tile.id),
          })
        }
      >
        <Play size={15} aria-hidden="true" />
        模拟落地
      </button>
      {!ready && <p className="hint">先完成棋盘就绪检查。</p>}
      {result && (
        <div className="economy-rent-events" role="status">
          {result.events
            .filter(({ type }) => type === "rent" || type === "bankrupt")
            .map((event) => (
              <p key={event.type}>{event.text}</p>
            ))}
        </div>
      )}
    </div>
  );
}
