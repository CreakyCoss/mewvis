import type { BoardModel } from "../model";

export const boardFieldNumber = (text: string, low: number, high = 1_000_000) =>
  Math.max(low, Math.min(high, Math.floor(Number(text) || 0)));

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
        <label className="form-field">
          每位玩家初始资金
          <input
            aria-label="棋盘初始资金"
            type="number"
            min={1}
            max={1000000}
            value={model.rules.initialCash}
            onChange={(e) => {
              const value = boardFieldNumber(e.target.value, 1);
              update((m) => {
                m.rules.initialCash = value;
              });
            }}
          />
        </label>
        <label className="form-field">
          每次经过起点收入
          <input
            aria-label="棋盘起点收入"
            type="number"
            min={0}
            max={1000000}
            value={model.rules.salary}
            onChange={(e) => {
              const value = boardFieldNumber(e.target.value, 0);
              update((m) => {
                m.rules.salary = value;
              });
            }}
          />
        </label>
        <label className="form-field">
          骰子面数
          <input
            aria-label="棋盘骰子面数"
            type="number"
            min={2}
            max={6}
            value={model.rules.diceSides}
            onChange={(e) => {
              const value = boardFieldNumber(e.target.value, 2, 6);
              update((m) => {
                m.rules.diceSides = value;
              });
            }}
          />
        </label>
        <label className="form-field">
          最多回合
          <input
            aria-label="棋盘回合上限"
            type="number"
            min={1}
            max={200}
            value={model.rules.maxTurns}
            onChange={(e) => {
              const value = boardFieldNumber(e.target.value, 1, 200);
              update((m) => {
                m.rules.maxTurns = value;
              });
            }}
          />
        </label>
        <label className="form-field">
          试玩随机种子
          <input
            aria-label="棋盘随机种子"
            type="number"
            min={0}
            max={4294967295}
            value={seed}
            onChange={(e) =>
              setSeed(boardFieldNumber(e.target.value, 0, 0xffffffff))
            }
          />
        </label>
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
