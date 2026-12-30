import { useState, type ReactNode } from "react";
import { LayoutGrid, SearchX } from "lucide-react";
import { matchesQuery, type CatalogItem } from "../catalog";
import type { View } from "../catalog-store";
import { ApplicationCard } from "./application-card";

export type CollectionProps = {
  items: CatalogItem[];
  view: View;
  query: string;
  pins: readonly string[];
  onOpen(item: CatalogItem): void;
  onDetails(item: CatalogItem): void;
  onPin(item: CatalogItem): void;
};

export const ApplicationCollection = ({
  items,
  view,
  pins,
  query,
  empty,
  onOpen,
  onDetails,
  onEdit,
  onPin,
  onMove,
  onClear,
}: CollectionProps & {
  empty: ReactNode;
  onEdit?(item: CatalogItem): void;
  onMove?(from: string, to: string): void;
  onClear(): void;
}) => {
  const [dragging, setDragging] = useState("");
  const [target, setTarget] = useState("");
  const matches = items.filter((item) => matchesQuery(item, query));
  if (!matches.length)
    return (
      <div className="launcher-empty">
        {query ? (
          <>
            <SearchX />
            没有找到匹配的应用<button onClick={onClear}>清空搜索</button>
          </>
        ) : (
          <>
            <LayoutGrid />
            {empty}
          </>
        )}
      </div>
    );
  const sort = onMove && !query ? onMove : undefined;
  const stop = () => {
    setTarget("");
    setDragging("");
  };
  return (
    <ul className={`launcher-items is-${view}`}>
      {matches.map((item, index) => (
        <li
          key={item.id}
          className="launcher-item"
          data-over={target === item.id || undefined}
          draggable={!!sort}
          onDragStart={(e) => {
            if (!sort) return;
            e.dataTransfer.setData("text/plain", item.id);
            e.dataTransfer.effectAllowed = "move";
            setDragging(item.id);
          }}
          onDragOver={(e) => {
            if (sort && dragging) {
              e.preventDefault();
              setTarget(item.id === dragging ? "" : item.id);
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setTarget("");
          }}
          onDrop={(e) => {
            if (sort && dragging) {
              e.preventDefault();
              sort(dragging, item.id);
              stop();
            }
          }}
          onDragEnd={stop}
        >
          <ApplicationCard
            item={item}
            view={view}
            pinned={pins.includes(item.id)}
            onOpen={() => (item.error ? onDetails(item) : onOpen(item))}
            onDetails={() => onDetails(item)}
            onPin={!item.error && (!item.project || item.version) ? () => onPin(item) : undefined}
            onFirst={sort && index > 0 ? () => sort(item.id, matches[0].id) : undefined}
            onEdit={onEdit && item.version && !item.error ? () => onEdit(item) : undefined}
          />
        </li>
      ))}
    </ul>
  );
};
