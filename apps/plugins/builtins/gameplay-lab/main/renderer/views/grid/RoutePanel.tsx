import { ArrowUp, ArrowDown } from "lucide-react";
import type { Node } from "../../../editor/protocol";
import type { PanelProps } from "../../registry";
import { useFinishAll } from "../shared/Input";

export function RoutePanel({
  host,
  snapshot,
  node,
}: { node: Node } & PanelProps) {
  const finish = useFinishAll();
  const sceneId = snapshot.sceneId;
  const list = node.children ?? [];
  function move(child: Node, index: number) {
    if (finish())
      host.submit(snapshot.stamp, {
        type: "moveNode",
        sceneId,
        parentId: node.id,
        nodeId: child.id,
        index,
      });
  }
  return (
    <details open>
      <summary>路线顺序 · {list.length} 格</summary>
      {list.map((child, i) => (
        <div key={child.id} className="gs-inline gs-route-item">
          <button
            onClick={() => host.focus({ kind: "node", sceneId, id: child.id })}
          >
            {i + 1}. {child.name}
          </button>
          <button
            className="gs-icon"
            aria-label={"提前" + child.name}
            disabled={snapshot.readOnly || i === 0}
            onClick={() => move(child, i - 1)}
          >
            <ArrowUp />
          </button>
          <button
            className="gs-icon"
            aria-label={"推后" + child.name}
            disabled={snapshot.readOnly || i === list.length - 1}
            onClick={() => move(child, i + 1)}
          >
            <ArrowDown />
          </button>
        </div>
      ))}
    </details>
  );
}
