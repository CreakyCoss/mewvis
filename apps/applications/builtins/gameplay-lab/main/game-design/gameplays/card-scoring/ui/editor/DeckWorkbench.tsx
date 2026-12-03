import {
  NativeSelect,
  NativeSelectOption,
} from "design-system/components/ui/native-select";
import { Layers3, Plus, Search, Settings2 } from "lucide-react";
import { useRef, useState } from "react";
import {
  MAX_CARD_DEFINITIONS,
  MAX_DECK_SIZE,
  MAX_DECKS,
  newCard,
  newDeck,
  type CardDefinition,
  type CardModel,
  type DeckDefinition,
} from "../../../../shared/cards/model";
import type { Issue } from "../../../../shared/contracts";
import { EditorWorkbench } from "../../../../shared/ui/editor/EditorWorkbench";
import {
  useEditHistory,
  type UpdateModel,
} from "../../../../shared/ui/editor/use-edit-history";
import { DeckCardInspector } from "./components/DeckCardInspector";
import { DeckEditor } from "./components/DeckEditor";
import "./deck-workbench.css";

function deckSize(deck: DeckDefinition) {
  return deck.entries.reduce((sum, entry) => sum + entry.count, 0);
}

export function DeckWorkbench({
  model,
  update,
  initialDeckId,
  issues,
  fix,
}: {
  model: CardModel;
  update: UpdateModel<CardModel>;
  initialDeckId?: string;
  issues: Issue[];
  fix(path: string): void;
}) {
  const firstDeck =
    model.decks.find(({ id }) => id === initialDeckId) ?? model.decks[0];
  const [deckId, setDeckId] = useState(firstDeck?.id ?? "");
  const [cardId, setCardId] = useState(
    initialDeckId ? "" : (firstDeck?.entries[0]?.card ?? ""),
  );
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [candidateId, setCandidateId] = useState("");
  const addDeckButton = useRef<HTMLButtonElement>(null);
  const addCardButton = useRef<HTMLButtonElement>(null);
  const deck = model.decks.find(({ id }) => id === deckId) ?? model.decks[0];
  const entry = deck?.entries.find(({ card }) => card === cardId);
  const total = deck ? deckSize(deck) : 0;
  const cards = new Map(model.cards.map((card) => [card.id, card]));
  const entryIds = new Set(deck?.entries.map(({ card }) => card));
  const available = model.cards.filter(({ id }) => !entryIds.has(id));
  const candidate =
    available.find(({ id }) => id === candidateId) ?? available[0];
  const search = query.trim().toLocaleLowerCase();
  const visible =
    deck?.entries.filter(({ card }) => {
      const definition = cards.get(card);
      const label = definition
        ? `${definition.name} ${definition.group}`
        : `缺失卡牌 ${card}`;
      return label.toLocaleLowerCase().includes(search);
    }) ?? [];
  const history = useEditHistory(model, update);

  function selectDeck(id: string) {
    setDeckId(id);
    setCardId("");
    setQuery("");
    setAdding(false);
  }

  function addDeck() {
    const next = newDeck();
    history.edit((draft) => {
      draft.decks.push(next);
    });
    selectDeck(next.id);
  }

  function addToDeck(card: CardDefinition, create: boolean) {
    if (!deck || entryIds.has(card.id) || total >= MAX_DECK_SIZE) return;
    history.edit((draft) => {
      if (create) draft.cards.push(card);
      draft.decks
        .find(({ id }) => id === deck.id)!
        .entries.push({ card: card.id, count: 1 });
    });
    setCardId(card.id);
    setQuery("");
    closeAddCards();
  }

  function closeAddCards() {
    setAdding(false);
    addCardButton.current?.focus();
  }

  function focusIssue(path: string) {
    if (path === "牌库" && !deck) {
      addDeckButton.current?.focus();
    } else if (model.decks.some(({ id }) => id === path)) {
      selectDeck(path);
    } else {
      fix(path);
    }
  }

  return (
    <EditorWorkbench
      className="deck-workbench"
      title="牌库工作台"
      history={history}
      onEscape={(event) => {
        if (!adding) return;
        event.preventDefault();
        closeAddCards();
      }}
      actions={
        <button
          ref={addDeckButton}
          className="button"
          type="button"
          disabled={model.decks.length >= MAX_DECKS}
          onClick={addDeck}
        >
          <Plus size={15} aria-hidden="true" />
          添加牌库
        </button>
      }
      outliner={{
        label: "牌库列表",
        title: "牌库列表",
        detail: String(model.decks.length),
        content: (
          <ul className="deck-workbench-list">
            {model.decks.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={deck?.id === item.id ? "true" : undefined}
                  data-content-key={`deck:${item.id}`}
                  onClick={() => selectDeck(item.id)}
                >
                  <Layers3 size={17} aria-hidden="true" />
                  <span>
                    <strong>{item.name || "未命名牌库"}</strong>
                    <small>
                      {item.entries.length} 种 · {deckSize(item)} 张
                    </small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ),
      }}
      canvas={{
        label: "牌库组成",
        title: deck ? deck.name || "未命名牌库" : "牌库组成",
        detail: deck && `${total} / ${MAX_DECK_SIZE} 张`,
        content: deck ? (
          <div className="deck-workbench-catalog">
            <div className="deck-workbench-toolbar">
              <label className="deck-workbench-search">
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="筛选牌库卡牌"
                  placeholder="按名称或分组筛选"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <button
                type="button"
                className="button"
                aria-pressed={!entry}
                onClick={() => setCardId("")}
              >
                <Settings2 size={15} aria-hidden="true" />
                牌库设置
              </button>
              <button
                ref={addCardButton}
                type="button"
                className="button primary"
                aria-expanded={adding}
                onClick={() => setAdding(!adding)}
              >
                <Plus size={15} aria-hidden="true" />
                添加卡牌
              </button>
            </div>
            {adding && (
              <div className="deck-workbench-add">
                {available.length > 0 ? (
                  <label className="form-field">
                    选择已有卡牌
                    <NativeSelect
                      aria-label="选择已有卡牌"
                      value={candidate?.id ?? ""}
                      size="sm"
                      onChange={(event) => setCandidateId(event.target.value)}
                    >
                      {available.map((card) => (
                        <NativeSelectOption key={card.id} value={card.id}>
                          {card.name || "未命名卡牌"} · {card.group} ·{" "}
                          {card.value}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </label>
                ) : (
                  <p className="hint">没有可加入的已有卡牌。</p>
                )}
                <div className="settings-actions">
                  {candidate && (
                    <button
                      type="button"
                      className="button"
                      disabled={total >= MAX_DECK_SIZE}
                      onClick={() => addToDeck(candidate, false)}
                    >
                      加入牌库
                    </button>
                  )}
                  <button
                    type="button"
                    className="button"
                    disabled={
                      total >= MAX_DECK_SIZE ||
                      model.cards.length >= MAX_CARD_DEFINITIONS
                    }
                    onClick={() => addToDeck(newCard(), true)}
                  >
                    新建并加入
                  </button>
                </div>
                {total >= MAX_DECK_SIZE && (
                  <p className="hint">牌库已满，请先减少卡牌数量。</p>
                )}
                {model.cards.length >= MAX_CARD_DEFINITIONS && (
                  <p className="hint">已达到卡牌定义数量上限。</p>
                )}
              </div>
            )}
            {visible.length > 0 ? (
              <ul className="deck-workbench-grid" aria-label="牌库卡牌网格">
                {visible.map(({ card: id, count }) => {
                  const card = cards.get(id);
                  const name = card ? card.name || "未命名卡牌" : "缺失卡牌";
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        className="deck-workbench-card"
                        data-missing={!card}
                        aria-pressed={cardId === id}
                        aria-label={`${name}，${card?.group || id}，${count} 张`}
                        onClick={() => setCardId(id)}
                      >
                        <span className="deck-workbench-card-meta">
                          <span>
                            {card?.group || (card ? "未分组" : "引用缺失")}
                          </span>
                          <b>×{count}</b>
                        </span>
                        <strong>{name}</strong>
                        <small>{card ? `基础值 ${card.value}` : id}</small>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="deck-workbench-empty hint">
                {deck.entries.length
                  ? "没有符合筛选条件的卡牌。"
                  : "牌库为空，点击「添加卡牌」开始配置。"}
              </p>
            )}
          </div>
        ) : (
          <p className="deck-workbench-empty hint">
            添加一个牌库，开始配置卡牌。
          </p>
        ),
      }}
      inspector={{
        label: "牌库检查器",
        title: entry ? "卡牌属性" : "牌库设置",
        content:
          deck &&
          (entry ? (
            <DeckCardInspector
              model={model}
              deck={deck}
              entry={entry}
              card={cards.get(entry.card)}
              available={available}
              maxCount={MAX_DECK_SIZE - total + entry.count}
              update={history.edit}
              select={(id) => {
                setQuery("");
                setCardId(id);
              }}
            />
          ) : (
            <DeckEditor
              key={deck.id}
              model={model}
              deck={deck}
              showEntries={false}
              update={history.edit}
            />
          )),
      }}
      issues={issues}
      onIssue={focusIssue}
      selection={
        entry
          ? cards.get(entry.card)?.name || "卡牌"
          : deck
            ? deck.name || "未命名牌库"
            : "没有牌库"
      }
    />
  );
}
