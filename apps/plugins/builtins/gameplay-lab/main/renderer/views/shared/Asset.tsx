import { useEffect, useState, type CSSProperties } from "react";
import { isObject, type Fields, type Value } from "../../../editor/protocol";
import type { AssetReader } from "../../contracts";

export function useAsset(reader: AssetReader, value?: Value) {
  const id =
    isObject(value) && value.ref === "asset" ? String(value.id) : undefined;
  const [item, set] = useState<{
    reader: AssetReader;
    id: string;
    url: string;
  }>();
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    let handle: { release(): void } | undefined;
    void reader.acquire(id, controller.signal).then(
      (resource) => {
        if (controller.signal.aborted) {
          resource.release();
          return;
        }
        handle = resource;
        set({ reader, id, url: resource.url });
      },
      () => {
        if (!controller.signal.aborted) set(undefined);
      },
    );
    return () => {
      controller.abort();
      handle?.release();
    };
  }, [reader, id]);
  return item && item.reader === reader && item.id === id
    ? item.url
    : undefined;
}
export function Sprite({
  reader,
  fields,
}: {
  reader: AssetReader;
  fields: Fields;
}) {
  const url = useAsset(reader, fields.image);
  if (!url) return null;
  const cols = Math.max(1, Number(fields.columns ?? 1)),
    rows = Math.max(1, Number(fields.rows ?? 1)),
    i = Number(fields.frame ?? 0);
  const style: CSSProperties = {
    backgroundImage: "url(" + url + ")",
    backgroundSize: cols * 100 + "% " + rows * 100 + "%",
    backgroundPosition:
      ((i % cols) * 100) / Math.max(cols - 1, 1) +
      "% " +
      (Math.floor(i / cols) * 100) / Math.max(rows - 1, 1) +
      "%",
  };
  return <span aria-hidden className="gs-sprite" style={style} />;
}
