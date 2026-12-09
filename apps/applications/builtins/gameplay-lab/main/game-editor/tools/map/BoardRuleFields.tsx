import { boardRuleFields } from "../../../game-design/gameplays/board-economy/definition";
import { IntegerFields } from "../../fields/IntegerFields";
import type { BoardModel } from "../../../game-design/gameplays/board-economy/model";

export function BoardRuleFields({
  model,
  update,
  seed,
  setSeed,
}: {
  model: BoardModel;
  update(change: (model: BoardModel) => void): void;
  seed: number;
  setSeed(n: number): void;
}) {
  return (
    <>
      <div className="rule-grid">
        {model.rules.players.map((name, i) => (
          <label className="form-field" key={i}>
            玩家 {i + 1} 名称
            <input
              aria-label={`棋盘玩家 ${i + 1} 名称`}
              maxLength={40}
              value={name}
              onChange={(e) => {
                const value = e.target.value;
                update((m) => {
                  m.rules.players[i] = value;
                });
              }}
            />
          </label>
        ))}
        <IntegerFields
          fields={boardRuleFields}
          values={model.rules}
          namePrefix="棋盘"
          change={(key, value) =>
            update((draft) => {
              draft.rules[key] = value;
            })
          }
        />
        <IntegerFields
          fields={[
            {
              key: "seed",
              label: "试玩随机种子",
              accessibleName: "随机种子",
              min: 0,
              max: 0xffffffff,
            },
          ]}
          values={{ seed }}
          namePrefix="棋盘"
          change={(_key, value) => setSeed(value)}
        />
      </div>

      <label className="form-field">
        玩法说明
        <textarea
          aria-label="棋盘玩法说明"
          value={model.description}
          maxLength={2000}
          onChange={(event) => {
            const value = event.target.value;
            update((draft) => {
              draft.description = value;
            });
          }}
        />
      </label>
    </>
  );
}
