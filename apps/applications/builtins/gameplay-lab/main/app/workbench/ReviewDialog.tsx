import { byId, type EditTarget } from "../../editor/protocol";
import { Dialog } from "../projects/Dialog";
import type { EditSession, SessionView, SubmitResult } from "./edit-session";
const labels: Record<EditTarget["kind"], string> = {
  scene: "场景",
  game: "游戏",
  node: "组件",
  param: "参数",
  rule: "规则",
  field: "简易字段",
  attribute: "属性",
  global: "全局变量",
  prototype: "实例原型",
  asset: "资源",
};
export function ReviewDialog({
  session,
  view,
  report,
}: {
  session: EditSession;
  view: SessionView;
  report: (r: SubmitResult) => SubmitResult;
}) {
  const { review, current } = view;
  if (!review) return null;
  const next = review.content;
  const cancel = () => session.cancel(review.ticket);
  const added = next.game.scenes.find((s) => !byId(current.game.scenes, s.id));
  const removed = current.game.scenes.find(
    (s) => !byId(next.game.scenes, s.id),
  );
  const changes = review.changes.filter(
    (t) => t.kind !== "game" && t.kind !== "scene",
  );
  const issues = review.diagnostics.filter((d) => d.blocks.includes("play"));
  return (
    <Dialog title="确认本次修改" close={cancel}>
      {added && <h3>新增场景 · {added.name}</h3>}
      {removed && <h3>移除场景 · {removed.name}</h3>}
      <p>
        场景 {current.game.scenes.length} → {next.game.scenes.length}　资源{" "}
        {current.assets.length} → {next.assets.length}
      </p>
      <p>涉及 {review.impact.length} 处已有引用，确认后可一次撤销。</p>
      {!!changes.length && (
        <details open={changes.length <= 6}>
          <summary>变更明细 · {changes.length}</summary>
          {changes.map((t, i) => (
            <p key={i}>
              {labels[t.kind]} · {t.id}
            </p>
          ))}
        </details>
      )}
      {!!review.impact.length && (
        <details>
          <summary>已有引用</summary>
          {review.impact.map((u, i) => (
            <p key={i}>
              {u.source.id} → {u.target.id} · {u.path.join(" / ")}
            </p>
          ))}
        </details>
      )}
      {issues.length > 0 && (
        <p role="alert">
          确认后需要修复以下问题才能试玩。
          {issues.map((d) => d.message).join(" · ")}
        </p>
      )}
      <footer>
        <button onClick={cancel}>取消</button>
        <button
          className="gs-primary"
          onClick={() => {
            const result = report(session.accept(review.ticket));
            if (added && result.status === "accepted")
              session.focus({ kind: "scene", id: added.id });
          }}
        >
          确认修改
        </button>
      </footer>
    </Dialog>
  );
}
