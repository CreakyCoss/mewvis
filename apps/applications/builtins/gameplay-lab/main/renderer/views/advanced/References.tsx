import { Link2, Unlink } from "lucide-react";
import {
  byId,
  isObject,
  readPath,
  type ParamRef,
  type Reference,
} from "../../../editor/protocol";
import { labelRule, ruleList, type InspectorProps } from "./tools";
function LinkList({
  ctx,
  items,
  dependencies = false,
}: {
  ctx: InspectorProps;
  items: Reference[];
  dependencies?: boolean;
}) {
  const { host, snap, perform } = ctx;
  return (
    <div className="gs-stack">
      {items.map((r, i) => {
        const t = dependencies ? r.target : r.source;
        const rule = t.kind === "rule" && byId(ruleList(snap, t), t.id);
        const label = rule ? labelRule(snap, rule) : t.id;
        const path = r.path.slice(0, -1);
        const ref = readPath(snap.game, path);
        const linked = r.kind === "use" && isObject(ref) && ref.ref === "param";
        const location = r.path.includes("when")
          ? "执行条件"
          : r.path.includes("on")
            ? "触发事件"
            : r.path.includes("then")
              ? "执行动作"
              : r.path.includes("initial")
                ? "初始值"
                : r.kind === "owner"
                  ? "归属"
                  : r.kind === "authoring"
                    ? "简易编辑"
                    : "配置";
        return (
          <div className="gs-inline" key={i}>
            <button
              className="gs-ref"
              disabled={t.kind === "asset"}
              title={r.path.join(" / ")}
              onClick={() => host.focus(t)}
            >
              {label}
              <small>
                {location} · {t.id}
              </small>
            </button>
            {linked && (
              <button
                className="gs-icon"
                disabled={snap.readOnly}
                aria-label={"仅解除" + location + "的参数绑定"}
                title="仅在此处保留当前值，停止跟随参数"
                onClick={() =>
                  perform({
                    type: "detachParameter",
                    path,
                    expected: ref as ParamRef,
                  })
                }
              >
                <Unlink />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
export function References({ ctx }: { ctx: InspectorProps }) {
  const { snap } = ctx,
    report = snap.inspect(snap.target).references;
  const active = report.uses.filter(
    (r) => r.kind !== "authoring" && r.kind !== "layout",
  );
  const bindings = report.uses.filter((r) => r.kind === "authoring");
  return (
    <>
      <h3>
        <Link2 />
        引用位置 · {active.length}
      </h3>
      {active.length ? (
        <LinkList ctx={ctx} items={active} />
      ) : (
        <small>暂无其他对象引用。</small>
      )}
      {bindings.length > 0 && (
        <details>
          <summary>简易编辑入口 · {bindings.length}</summary>
          <LinkList ctx={ctx} items={bindings} />
        </details>
      )}
      {report.dependencies.length > 0 && (
        <details open={snap.target.kind === "rule"}>
          <summary>使用的对象 · {report.dependencies.length}</summary>
          <LinkList ctx={ctx} items={report.dependencies} dependencies />
        </details>
      )}
      {!report.complete && <p>部分定义尚未加载，引用结果可能不完整。</p>}
    </>
  );
}
