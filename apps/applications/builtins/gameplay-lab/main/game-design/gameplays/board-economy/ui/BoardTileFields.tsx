import {
  NativeSelect,
  NativeSelectOption,
} from "design-system/components/ui/native-select";
import { ArrowDown, ArrowUp, Copy, Trash2 } from "lucide-react";
import { boardTileNames, type BoardTile, type BoardTileType } from "../model";
import { boardFieldNumber } from "./BoardRuleFields";

export function BoardTileFields({
  tile,
  index,
  count,
  atLimit,
  firstIsStart,
  hasStart,
  change,
  move,
  duplicate,
  remove,
}: {
  tile: BoardTile;
  index: number;
  count: number;
  atLimit: boolean;
  firstIsStart: boolean;
  hasStart: boolean;
  change(fields: Partial<BoardTile>): void;
  move(direction: -1 | 1): void;
  duplicate(): void;
  remove(): void;
}) {
  const fixedStart = index === 0 && tile.type === "start";
  const choices: BoardTileType[] =
    tile.type === "start" || (index === 0 && !hasStart)
      ? ["start", "property", "rest"]
      : ["property", "rest"];
  return (
    <>
      <div className="economy-edit-properties">
        <label className="form-field">
          名称
          <input
            aria-label={`地块 ${index + 1} 名称`}
            maxLength={40}
            value={tile.name}
            onChange={(event) => change({ name: event.target.value })}
          />
        </label>
        <label className="form-field">
          类型
          {fixedStart ? (
            <input aria-label="地块类型" value="起点" readOnly />
          ) : (
            <NativeSelect
              size="sm"
              aria-label={`地块 ${index + 1} 类型`}
              value={tile.type}
              onChange={(event) => {
                const type = event.target.value as BoardTileType;
                change({
                  type,
                  price: type === "property" ? 20 : 0,
                  rent: type === "property" ? 5 : 0,
                });
              }}
            >
              {choices.map((type) => (
                <NativeSelectOption key={type} value={type}>
                  {boardTileNames[type]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </label>
        {tile.type === "property" && (
          <div className="economy-edit-field-pair">
            <label className="form-field">
              售价
              <input
                aria-label={`地块 ${index + 1} 价格`}
                type="number"
                min={1}
                max={1000000}
                value={tile.price}
                onChange={(event) =>
                  change({ price: boardFieldNumber(event.target.value, 1) })
                }
              />
            </label>
            <label className="form-field">
              租金
              <input
                aria-label={`地块 ${index + 1} 租金`}
                type="number"
                min={1}
                max={1000000}
                value={tile.rent}
                onChange={(event) =>
                  change({ rent: boardFieldNumber(event.target.value, 1) })
                }
              />
            </label>
          </div>
        )}
      </div>
      <div className="economy-tile-tools">
        <button
          type="button"
          className="button"
          disabled={!firstIsStart || tile.type === "start" || index <= 1}
          onClick={() => move(-1)}
        >
          <ArrowUp size={15} aria-hidden="true" />
          前移
        </button>
        <button
          type="button"
          className="button"
          disabled={
            !firstIsStart ||
            tile.type === "start" ||
            index === 0 ||
            index === count - 1
          }
          onClick={() => move(1)}
        >
          <ArrowDown size={15} aria-hidden="true" />
          后移
        </button>
        <button
          type="button"
          className="button"
          disabled={!firstIsStart || tile.type === "start" || atLimit}
          onClick={duplicate}
        >
          <Copy size={15} aria-hidden="true" />
          复制
        </button>
        <button
          type="button"
          className="text-button"
          disabled={fixedStart}
          onClick={remove}
        >
          <Trash2 size={15} aria-hidden="true" />
          删除
        </button>
      </div>
    </>
  );
}
