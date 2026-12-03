import {
  NativeSelect,
  NativeSelectOption,
} from "design-system/components/ui/native-select";
import {
  MAX_CARD_COPIES,
  type CardDefinition,
  type CardModel,
  type DeckDefinition,
  type DeckEntry,
} from "../../../../../shared/cards/model";
import type { UpdateModel } from "../../../../../shared/ui/editor/use-edit-history";
import { amount } from "../../../../../shared/ui/turn/EffectsEditor";

export function DeckCardInspector({
  model,
  deck,
  entry,
  card,
  available,
  maxCount,
  update,
  select,
}: {
  model: CardModel;
  deck: DeckDefinition;
  entry: DeckEntry;
  card?: CardDefinition;
  available: CardDefinition[];
  maxCount: number;
  update: UpdateModel<CardModel>;
  select(id: string): void;
}) {
  const otherDecks = model.decks.filter(
    (item) =>
      item.id !== deck.id &&
      item.entries.some(({ card }) => card === entry.card),
  );
  const countLimit = Math.min(MAX_CARD_COPIES, maxCount);
  function changeDeck(change: (entries: DeckEntry[], index: number) => void) {
    update((draft) => {
      const entries = draft.decks.find(({ id }) => id === deck.id)?.entries;
      const index = entries?.findIndex(({ card }) => card === entry.card) ?? -1;
      if (entries && index >= 0) change(entries, index);
    });
  }

  function patchCard(fields: Partial<CardDefinition>) {
    update((draft) => {
      const target = draft.cards.find(({ id }) => id === entry.card);
      if (target) Object.assign(target, fields);
    });
  }

  return (
    <div className="deck-card-inspector">
      <section className="deck-card-inspector-section">
        <h3>在「{deck.name || "未命名牌库"}」中</h3>
        <label className="form-field">
          牌库数量
          <input
            type="number"
            min={1}
            max={countLimit}
            value={entry.count}
            onChange={(event) => {
              const count = amount(event.target.value, 1, countLimit);
              changeDeck((entries, index) => {
                entries[index].count = count;
              });
            }}
          />
        </label>
        {countLimit < MAX_CARD_COPIES && (
          <p className="hint">
            当前剩余容量允许这张牌最多放入 {countLimit} 张。
          </p>
        )}
        {available.length > 0 && (
          <label className="form-field">
            替换卡牌
            <NativeSelect
              aria-label="替换卡牌"
              value=""
              size="sm"
              onChange={(event) => {
                const id = event.target.value;
                changeDeck((entries, index) => {
                  entries[index].card = id;
                });
                select(id);
              }}
            >
              <NativeSelectOption value="" disabled>
                选择替换卡牌
              </NativeSelectOption>
              {available.map((item) => (
                <NativeSelectOption key={item.id} value={item.id}>
                  {item.name || "未命名卡牌"} · {item.group} · {item.value}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
        )}
        <button
          type="button"
          className="text-button danger-text"
          onClick={() =>
            changeDeck((entries, index) => {
              entries.splice(index, 1);
            })
          }
        >
          从牌库移除
        </button>
      </section>
      {card ? (
        <section className="deck-card-inspector-section">
          <h3>卡牌定义</h3>
          {otherDecks.length > 0 && (
            <p className="deck-card-references">
              定义也用于：
              {otherDecks.map((item) => item.name || "未命名牌库").join("、")}
            </p>
          )}
          <label className="form-field">
            卡牌名称
            <input
              value={card.name}
              maxLength={300}
              onChange={(event) => patchCard({ name: event.target.value })}
            />
          </label>
          <div className="deck-card-inspector-stats">
            <label className="form-field">
              分组
              <input
                value={card.group}
                maxLength={300}
                onChange={(event) => patchCard({ group: event.target.value })}
              />
            </label>
            <label className="form-field">
              基础值
              <input
                type="number"
                min={0}
                max={1_000_000}
                value={card.value}
                onChange={(event) =>
                  patchCard({ value: amount(event.target.value) })
                }
              />
            </label>
          </div>
          <label className="form-field">
            说明
            <textarea
              rows={4}
              maxLength={2000}
              value={card.description}
              onChange={(event) =>
                patchCard({ description: event.target.value })
              }
            />
          </label>
        </section>
      ) : (
        <p className="form-error">卡牌定义已缺失。可替换卡牌或从牌库移除。</p>
      )}
    </div>
  );
}
