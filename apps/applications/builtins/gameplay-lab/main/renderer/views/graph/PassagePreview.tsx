import { ArrowRight } from "lucide-react";
import { isObject, type VisibleEntity } from "../../../editor/protocol";
import type { AssetReader } from "../../contracts";
import { Passage } from "./Passage";

export function PassagePreview({
  flow,
  entities,
  selected,
  assets,
  focus,
}: {
  flow: VisibleEntity;
  entities: VisibleEntity[];
  selected?: string;
  assets: AssetReader;
  focus: (n: VisibleEntity) => void;
}) {
  const chapters = entities.filter(
    (n) => n.parent === flow.id && n.type === "graph.passage",
  );
  const node = entities.find((n) => n.id === selected);
  const entry = flow.props.entry;
  const chapter =
    chapters.find((n) => n === node || n.id === node?.parent) ??
    chapters.find((n) => isObject(entry) && n.id === entry.id) ??
    chapters[0];
  if (!chapter)
    return (
      <button onClick={() => focus(flow)}>为「{flow.name}」添加段落</button>
    );
  return (
    <div className="gs-passage-preview">
      <Passage
        flow={{ ...flow, state: { current: chapter.id } }}
        entities={entities}
        assets={assets}
      >
        <div className="gs-decisions">
          {entities
            .filter((c) => c.parent === chapter.id)
            .map((c) => {
              const link = c.props.target;
              const to = isObject(link)
                ? chapters.find((n) => n.id === link.id)
                : undefined;
              return (
                <button
                  key={c.id}
                  aria-pressed={c === node}
                  onClick={() => focus(c)}
                >
                  <span>{String(c.props.caption ?? c.name)}</span>
                  <ArrowRight />
                  {to?.name ?? "未连接"}
                </button>
              );
            })}
        </div>
      </Passage>
      <div className="gs-between">
        <select
          aria-label="预览段落"
          value={chapter.id}
          onChange={(e) =>
            focus(chapters.find((n) => n.id === e.target.value)!)
          }
        >
          {chapters.map((n) => (
            <option key={n.id} value={n.id}>
              {n.name}
            </option>
          ))}
        </select>
        <button onClick={() => focus(chapter)}>
          编辑本段
          <ArrowRight />
        </button>
      </div>
    </div>
  );
}
