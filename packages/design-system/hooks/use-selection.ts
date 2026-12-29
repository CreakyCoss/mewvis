import { useState } from "react";

export type SelectionKey = string | number;

type SelectionOptions<Key extends SelectionKey> = {
  /** IDs on this page, after filtering. Never pass array indices. */
  visibleKeys: readonly Key[];
} & (
  { selectedKeys: ReadonlySet<Key>; onChange: (keys: Set<Key>) => void } | { selectedKeys?: never; onChange?: never }
);

/** Change only the specified IDs. Filtering and paging must not discard other selections. */
export function selectionFor<Key extends SelectionKey>(
  visibleKeys: readonly Key[],
  selectedKeys: ReadonlySet<Key>,
  onChange: (keys: Set<Key>) => void,
) {
  const visible = visibleKeys.filter((key) => selectedKeys.has(key));
  const all = visible.length > 0 && visible.length === visibleKeys.length;
  const checked: boolean | "indeterminate" = all || (visible.length ? "indeterminate" : false);

  function update(keys: readonly Key[], selected: boolean) {
    const next = new Set(selectedKeys);
    for (const key of keys) {
      if (selected) next.add(key);
      else next.delete(key);
    }
    onChange(next);
  }

  return {
    count: selectedKeys.size,
    visible,
    hiddenCount: selectedKeys.size - visible.length,
    checked,
    has: (key: Key) => selectedKeys.has(key),
    select: (key: Key, selected: boolean) => update([key], selected),
    selectVisible: (selected: boolean) => update(visibleKeys, selected),
    clear: () => onChange(new Set<Key>()),
  };
}

export type Selection<Key extends SelectionKey> = ReturnType<typeof selectionFor<Key>>;

/** Own the selection here or supply both selectedKeys and onChange. */
export function useSelection<Key extends SelectionKey>(options: SelectionOptions<Key>) {
  const [local, setLocal] = useState<Set<Key>>(() => new Set());
  return selectionFor(options.visibleKeys, options.selectedKeys ?? local, options.onChange ?? setLocal);
}
