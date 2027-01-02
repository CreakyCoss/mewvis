import { useState } from "react";
import {
  ArrowDown,
  ChevronRight,
  GitBranch,
  Map,
  Plus,
  BookOpen,
  Workflow,
} from "lucide-react";
import { labelRule, type InspectorProps } from "./tools";
import { describeFlow, ruleLinks } from "./rule-flow";
import { useFinishAll } from "../shared/Input";

type Props = {
  ctx: InspectorProps;
  links: ReturnType<typeof ruleLinks>;
};
export function RuleList({
  ctx,
  links,
  library,
  add,
}: Props & { library: () => void; add: () => void }) {
  const { host, snap } = ctx;
  return (
    <>
      <div className="gs-button-row">
        {snap.target.kind !== "prototype" && snap.target.kind !== "game" && (
          <button disabled={snap.readOnly} onClick={library}>
            <BookOpen />
            从规则库添加
          </button>
        )}
        <button disabled={snap.readOnly} onClick={add}>
          <Plus />
          {snap.target.kind === "game" ? "整局规则" : "自定义规则"}
        </button>
      </div>
      <section className="gs-stack">
        <h3>
          {snap.target.kind === "node" ? "所属规则" : "关联规则"} ·{" "}
          {links.length}
        </h3>
        {links.map(({ rule, target }, i) => (
          <button className="gs-ref" key={i} onClick={() => host.focus(target)}>
            {labelRule(snap, rule)}
            <small>
              {rule.id} · {rule.when ? "有条件 · " : ""}
              {rule.then.length} 个动作
            </small>
          </button>
        ))}
        {!links.length && (
          <p>
            还没有关联的规则。添加规则后，可以在逻辑图中查看触发顺序和动作。
          </p>
        )}
      </section>
    </>
  );
}

export function RuleFlow({
  ctx,
  links,
  edit,
  trial,
  expanded,
  expand,
}: Props & {
  edit: () => void;
  trial?: () => void;
  expanded: boolean;
  expand: (value: boolean) => void;
}) {
  const { snap, host } = ctx;
  const [choice, select] = useState(0);
  const finish = useFinishAll();
  const index = choice < links.length ? choice : 0;
  const link = links[index];
  if (!link) return null;
  const { rule, target } = link;
  const flow = describeFlow(snap, link);
  const open = () => {
    if (!finish()) return;
    host.focus(target);
    if (!snap.readOnly) edit();
  };
  const next = expanded ? <ArrowDown /> : <ChevronRight />;
  return (
    <section
      className="gs-rule-flow"
      data-expanded={expanded}
      aria-label="规则逻辑"
    >
      <div className="gs-between">
        <GitBranch />
        {links.length === 1 ? (
          <strong>{labelRule(snap, rule)}</strong>
        ) : (
          <select
            aria-label="选择预览规则"
            value={index}
            onChange={(e) => select(Number(e.target.value))}
          >
            {links.map(({ rule }, i) => (
              <option key={i} value={i}>
                {labelRule(snap, rule)} · {rule.id}
              </option>
            ))}
          </select>
        )}
        <button
          aria-expanded={expanded}
          onClick={() => {
            if (finish()) expand(!expanded);
          }}
        >
          {expanded ? (
            <>
              <Map />
              回到场景
            </>
          ) : (
            <>
              展开逻辑图
              <ChevronRight />
            </>
          )}
        </button>
      </div>
      <div className="gs-chain">
        <button onClick={open}>
          <small>触发</small>
          <span>{flow.event}</span>
        </button>
        {flow.condition && (
          <>
            {next}
            <button onClick={open}>
              <small>条件</small>
              <span>{flow.condition}</span>
            </button>
          </>
        )}
        {expanded && flow.condition && (
          <div className="gs-fork">
            <span>满足条件，继续执行</span>
            <span>不满足，跳过此规则</span>
          </div>
        )}
        {flow.selection && (
          <>
            {next}
            <button onClick={open}>
              <small>目标</small>
              <span>{flow.selection}</span>
            </button>
          </>
        )}
        {expanded ? (
          flow.actions.map((action, i) => (
            <div className="gs-flow-step" key={i}>
              {next}
              <button onClick={open}>
                <small>动作 {i + 1}</small>
                <span>{action}</span>
              </button>
            </div>
          ))
        ) : (
          <>
            {next}
            <button onClick={open}>
              <small>执行 · {flow.actions.length} 项</small>
              <span>{flow.actions[0] ?? "无动作"}</span>
            </button>
          </>
        )}
      </div>
      {expanded && (
        <div className="gs-button-row">
          <button className="gs-primary" onClick={open}>
            <Workflow />
            {snap.readOnly ? "定位规则" : "修改这条规则"}
          </button>
          {trial && (
            <button
              onClick={() => {
                if (finish()) trial();
              }}
            >
              操作试算
            </button>
          )}
        </div>
      )}
    </section>
  );
}
