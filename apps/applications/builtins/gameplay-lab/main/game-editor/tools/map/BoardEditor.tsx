import { Flag, Plus, Trees, Warehouse } from "lucide-react";
import {
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";
import type { Issue } from "../../../game-design/shared/contracts";
import { uid } from "../../../game-design/shared/utils";
import {
  canPlaceBoardTile,
  placeBoardTile,
  type BoardPlacement,
} from "../../../game-design/gameplays/board-economy/editing";
import {
  BOARD_TILE_LIMIT,
  newBoardTile,
  type BoardModel,
  type BoardTile,
} from "../../../game-design/gameplays/board-economy/model";
import {
  EditorWorkbench,
  useEditorViewport,
} from "../../workbench/EditorWorkbench";
import { EditorViewport } from "../../workbench/EditorViewport";
import { useEditHistory } from "../../workbench/use-edit-history";
import {
  boardCanvasGap,
  boardCanvasTileHeight,
  boardCanvasTileWidth,
  boardPositions,
} from "./board-layout";
import { BoardMapEditor } from "./BoardMapEditor";
import { BoardRentPreview } from "./BoardRentPreview";
import { BoardRuleFields } from "./BoardRuleFields";
import { BoardTileFields } from "./BoardTileFields";

const tileIcons = { start: Flag, property: Warehouse, rest: Trees };
const dragType = "application/x-mewvis-board-tile";

export function BoardEditor({
  model,
  issues,
  update,
  seed,
  setSeed,
  brief,
}: {
  model: BoardModel;
  issues: Issue[];
  update(change: (m: BoardModel) => void): void;
  seed: number;
  setSeed(n: number): void;
  brief?: ReactNode;
}) {
  const [selectedId, setSelectedId] = useState<string>();
  const [panel, setPanel] = useState<"tile" | "rules" | "preview">("tile");
  const [placement, setPlacement] = useState<BoardPlacement | null>(null);
  const [status, setStatus] = useState("");
  const viewport = useEditorViewport();
  const { pan, setPan } = viewport;
  const history = useEditHistory(model, update);
  const mapRef = useRef<HTMLDivElement>(null);
  const focusTile = useRef<string | null>(null);
  const placementTrigger = useRef<HTMLButtonElement | null>(null);
  const dragging = useRef(false);
  const { tiles } = model;
  const { side } = boardPositions(tiles.length);
  const tile = tiles.find(({ id }) => id === selectedId) ?? tiles[0];
  const index = tile ? tiles.indexOf(tile) : -1;
  const firstIsStart = tiles[0]?.type === "start";
  const hasStart = tiles.some(({ type }) => type === "start");
  const atLimit = tiles.length >= BOARD_TILE_LIMIT;

  useLayoutEffect(() => {
    const id = focusTile.current;
    if (!id) return;
    focusTile.current = null;
    mapRef.current
      ?.querySelector<HTMLButtonElement>(`[data-tile-id="${CSS.escape(id)}"]`)
      ?.focus();
  }, [tiles]);

  function cancelPlacement(restoreFocus = false) {
    setPlacement(null);
    if (restoreFocus) placementTrigger.current?.focus();
    placementTrigger.current = null;
  }

  function select(id: string) {
    setSelectedId(id);
    if (panel !== "preview") setPanel("tile");
    cancelPlacement();
    setStatus("");
  }

  function commitPlacement(next: BoardPlacement, after: string) {
    if (!canPlaceBoardTile(model, next, after)) return;
    const id = next.kind === "insert" ? next.tile.id : next.tileId;
    focusTile.current = id;
    history.edit((draft) => placeBoardTile(draft, next, after));
    setSelectedId(id);
    setPanel("tile");
    setStatus(
      next.kind === "insert" ? `已添加 ${next.tile.name}` : "已调整地块顺序",
    );
    cancelPlacement();
  }

  function startDrag(
    event: DragEvent<HTMLButtonElement>,
    next: BoardPlacement,
  ) {
    setPan(false);
    event.dataTransfer.setData(dragType, "tile");
    event.dataTransfer.setData("text/plain", "棋盘地块");
    event.dataTransfer.effectAllowed = next.kind === "insert" ? "copy" : "move";
    dragging.current = true;
    setPlacement(next);
    setStatus("");
  }

  function acceptDrag(event: DragEvent<HTMLButtonElement>) {
    return (
      dragging.current &&
      !!placement &&
      event.dataTransfer.types.includes(dragType)
    );
  }

  function addStart() {
    const existing = tiles.find(({ type }) => type === "start");
    const start = existing ?? newBoardTile("start");
    focusTile.current = start.id;
    history.edit((draft) => {
      const at = draft.tiles.findIndex(({ id }) => id === start.id);
      if (at >= 0) draft.tiles.unshift(draft.tiles.splice(at, 1)[0]);
      else if (draft.tiles.length < BOARD_TILE_LIMIT)
        draft.tiles.unshift(start);
    });
    setSelectedId(start.id);
    setPanel("tile");
    setStatus(existing ? "已将起点移到首格" : "已添加起点");
  }

  function changeTile(fields: Partial<BoardTile>) {
    if (!tile) return;
    history.edit((draft) => {
      const current = draft.tiles.find(({ id }) => id === tile.id);
      if (current) Object.assign(current, fields);
    });
  }

  function removeTile() {
    if (!tile) return;
    const neighbor = tiles[index + 1] ?? tiles[index - 1];
    focusTile.current = neighbor?.id ?? null;
    setSelectedId(neighbor?.id);
    history.edit((draft) => {
      const at = draft.tiles.findIndex(({ id }) => id === tile.id);
      if (at >= 0 && (at > 0 || draft.tiles[at].type !== "start"))
        draft.tiles.splice(at, 1);
    });
    setStatus(`已删除 ${tile.name || "地块"}`);
    cancelPlacement();
  }

  const showPanel = (pane: typeof panel) => {
    setPanel(pane);
    cancelPlacement();
  };

  function applyHistory(direction: "undo" | "redo") {
    cancelPlacement();
    history[direction]();
    setStatus(direction === "undo" ? "已撤销" : "已重做");
  }

  function chooseTool(move: boolean) {
    setPan(move);
    cancelPlacement();
    setStatus("");
  }

  return (
    <EditorWorkbench
      className="economy-map-editor"
      title="棋盘编辑器"
      history={{
        ...history,
        undo: () => applyHistory("undo"),
        redo: () => applyHistory("redo"),
      }}
      viewport={viewport}
      chooseTool={chooseTool}
      onEscape={(event) => {
        if (!placement) return;
        event.preventDefault();
        cancelPlacement(true);
      }}
      actions={
        <button
          type="button"
          className="button economy-rent-toggle"
          aria-pressed={panel === "preview"}
          onClick={() => showPanel(panel === "preview" ? "tile" : "preview")}
        >
          {panel === "preview" ? "返回编辑" : "落地试算"}
        </button>
      }
      outliner={{
        label: "地块大纲",
        title: "地块顺序",
        detail: `${tiles.length} / ${BOARD_TILE_LIMIT}`,
        content: (
          <>
            <ol className="economy-outliner-list">
              {tiles.map((land, position) => {
                const Icon = tileIcons[land.type];
                return (
                  <li key={land.id}>
                    <button
                      type="button"
                      aria-current={tile?.id === land.id ? "true" : undefined}
                      onClick={() => {
                        select(land.id);
                        mapRef.current
                          ?.querySelector(
                            `[data-tile-id="${CSS.escape(land.id)}"]`,
                          )
                          ?.scrollIntoView({
                            block: "nearest",
                            inline: "nearest",
                          });
                      }}
                    >
                      <span className="economy-outliner-index">
                        {String(position + 1).padStart(2, "0")}
                      </span>
                      <Icon size={15} aria-hidden="true" />
                      <span>{land.name || "未命名地块"}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <div className="economy-palette">
              <h2>地块工具箱</h2>
              <div
                className="economy-edit-tools"
                role="group"
                aria-label="地块工具箱"
              >
                {!firstIsStart && (
                  <button
                    type="button"
                    className="button"
                    disabled={atLimit && !hasStart}
                    onClick={addStart}
                  >
                    <Flag size={15} aria-hidden="true" />
                    {hasStart ? "将起点移到首格" : "添加起点"}
                  </button>
                )}
                {(
                  [
                    { type: "property", label: "添加地产", Icon: Warehouse },
                    { type: "rest", label: "添加休息地", Icon: Trees },
                  ] as const
                ).map(({ type, label, Icon }) => {
                  const armed =
                    placement?.kind === "insert" &&
                    placement.tile.type === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      className="button economy-edit-tool"
                      disabled={!firstIsStart || atLimit}
                      aria-pressed={armed}
                      draggable={firstIsStart && !atLimit}
                      onClick={(event) => {
                        if (armed) cancelPlacement();
                        else {
                          setPan(false);
                          placementTrigger.current = event.currentTarget;
                          setPlacement({
                            kind: "insert",
                            tile: newBoardTile(type),
                          });
                          setPanel("tile");
                          setStatus("");
                        }
                      }}
                      onDragStart={(event) =>
                        startDrag(event, {
                          kind: "insert",
                          tile: newBoardTile(type),
                        })
                      }
                      onDragEnd={() => {
                        dragging.current = false;
                        cancelPlacement();
                      }}
                    >
                      <Icon size={15} aria-hidden="true" />
                      {label}
                    </button>
                  );
                })}
                {placement && !dragging.current && (
                  <button
                    type="button"
                    className="button"
                    onClick={() => cancelPlacement(true)}
                  >
                    取消放置
                  </button>
                )}
              </div>
            </div>
          </>
        ),
      }}
      canvas={{
        label: "棋盘地图",
        title: "棋盘地图",
        detail: "顺时针路线",
        content: (
          <>
            <EditorViewport
              width={side * boardCanvasTileWidth + (side - 1) * boardCanvasGap}
              height={
                side * boardCanvasTileHeight + (side - 1) * boardCanvasGap
              }
              label="棋盘画布"
              zoom={viewport.zoom}
              pan={pan}
              setFit={viewport.setFit}
            >
              {(effectiveScale) => (
                <>
                  {tiles.length ? (
                    <BoardMapEditor
                      model={model}
                      selectedId={tile?.id}
                      scale={effectiveScale}
                      pan={pan}
                      placement={placement}
                      mapRef={mapRef}
                      select={select}
                      startDrag={startDrag}
                      cancelDrag={() => {
                        dragging.current = false;
                        cancelPlacement();
                      }}
                      dragOver={(event) => {
                        if (!acceptDrag(event)) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect =
                          placement?.kind === "insert" ? "copy" : "move";
                        event.currentTarget.dataset.over = "";
                      }}
                      drop={(event, after) => {
                        if (!acceptDrag(event) || !placement) return;
                        event.preventDefault();
                        dragging.current = false;
                        commitPlacement(placement, after);
                      }}
                      place={(after) => {
                        if (placement) commitPlacement(placement, after);
                      }}
                    />
                  ) : (
                    <div className="economy-map-empty">
                      <Flag size={24} aria-hidden="true" />
                      <p>添加起点，建立环形路线的第一格。</p>
                    </div>
                  )}
                </>
              )}
            </EditorViewport>
            <p className="hint economy-edit-help" role="status">
              {status ||
                (placement
                  ? "放到「＋」处，后面的地块会顺延。"
                  : pan
                    ? "拖动画布，使用选择工具继续编辑地块。"
                    : !firstIsStart
                      ? atLimit && !hasStart
                        ? "将首格类型改为起点，继续编辑路线。"
                        : "起点须位于首格。"
                      : atLimit
                        ? "已达地块上限。仍可拖动地块调整顺序。"
                        : "拖入新地块，或点选类型后点「＋」。拖动已有地块可调整顺序。")}
            </p>
          </>
        ),
      }}
      inspector={{
        label: "棋盘属性",
        title: "检查器",
        content: (
          <>
            <div
              className="economy-edit-panel-tabs"
              role="group"
              aria-label="棋盘属性面板"
            >
              <button
                type="button"
                className="button"
                aria-pressed={panel === "tile"}
                onClick={() => showPanel("tile")}
              >
                地块属性
              </button>
              <button
                type="button"
                className="button"
                aria-pressed={panel === "rules"}
                onClick={() => showPanel("rules")}
              >
                全局规则
              </button>
            </div>
            {panel === "rules" ? (
              <BoardRuleFields
                model={model}
                update={history.edit}
                seed={seed}
                setSeed={setSeed}
              />
            ) : panel === "preview" ? (
              <BoardRentPreview
                key={tile?.id}
                model={model}
                tile={tile}
                ready={!issues.length}
              />
            ) : tile ? (
              <>
                <div className="economy-edit-heading">
                  <h2>{tile.name || "未命名地块"}</h2>
                  <span className="hint">第 {index + 1} 格</span>
                </div>
                <BoardTileFields
                  tile={tile}
                  index={index}
                  count={tiles.length}
                  atLimit={atLimit}
                  firstIsStart={firstIsStart}
                  hasStart={hasStart}
                  change={changeTile}
                  move={(offset) => {
                    const after = tiles[index + (offset === -1 ? -2 : 1)];
                    if (after)
                      commitPlacement(
                        { kind: "move", tileId: tile.id },
                        after.id,
                      );
                  }}
                  duplicate={() =>
                    commitPlacement(
                      {
                        kind: "insert",
                        tile: {
                          ...tile,
                          id: uid("tile"),
                          name: (tile.name + " 副本").slice(0, 40),
                        },
                      },
                      tile.id,
                    )
                  }
                  remove={removeTile}
                />
              </>
            ) : (
              <p className="hint">
                <Plus size={15} aria-hidden="true" /> 选中一个地块即可编辑。
              </p>
            )}
            {brief && (
              <details className="economy-editor-brief">
                <summary>设计问题</summary>
                {brief}
              </details>
            )}
          </>
        ),
      }}
      issues={issues}
      selection={
        tile
          ? `第 ${index + 1} 格 · ${tile.name || "未命名地块"}`
          : "未选中地块"
      }
    />
  );
}
