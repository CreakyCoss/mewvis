import type { AssetReader } from "../../contracts";
import type { VisibleEntity } from "../../../editor/protocol";
import { useAsset } from "../shared/Asset";
export function Passage({
  flow,
  entities,
  assets,
}: {
  flow: VisibleEntity;
  entities: VisibleEntity[];
  assets: AssetReader;
}) {
  const current = entities.find((e) => e.id === flow.state.current);
  const url = useAsset(assets, current?.props.image ?? flow.props.image);
  return (
    <article
      className="gs-story"
      style={
        url
          ? {
              backgroundImage:
                "linear-gradient(180deg,#06172212 10%,#071520ed 100%),url(" +
                url +
                ")",
            }
          : undefined
      }
    >
      <div>
        <span>{flow.name}</span>
        <h2>{current?.name ?? "等待进入段落"}</h2>
        <p>{String(current?.props.body ?? "")}</p>
      </div>
    </article>
  );
}
