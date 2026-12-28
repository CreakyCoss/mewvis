import { useState } from "react";
import { BookOpen, Check, ChevronRight, RotateCcw } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { appearanceDensities } from "design-system/lib/appearance";
import { corners, icons, shadows, typography } from "./catalog";
import type { Samples } from "./samples";
import { CopyValue, SectionTitle, useMedia } from "./ui";

type Props = { samples: Samples; compact?: boolean };

export function TypeGuide({ samples, compact }: Props) {
  return (
    <section>
      {!compact && (
        <>
          <SectionTitle title="文字层级">
            <span>系统无衬线字体</span>
          </SectionTitle>
          <article className="lab-sample grid gap-3">
            <h3 className="text-title font-semibold">一周设计回顾</h3>
            <p className="max-w-prose text-body">
              将灵感收进笔记，把相近的内容放在一起。下次打开时，从上次停下的地方继续。
            </p>
            <span className="text-caption text-muted-foreground">更新于今天 10:24</span>
          </article>
        </>
      )}
      <div className={!compact ? "lab-divider" : undefined}>
        {compact ? (
          <SectionTitle title="文字排版" page="type">
            <span>字号 / 行高 · px</span>
          </SectionTitle>
        ) : (
          <SectionTitle title="字号与行高">
            <span>字号 / 行高 · px · 字重</span>
          </SectionTitle>
        )}
        {typography.map(([key, name, weight]) => {
          if (compact && key === "text-label") return null;
          const { size, leading } = samples.text[key];
          return (
            <div key={key} className={compact ? "lab-mini-type" : "lab-type"}>
              <span style={{ fontWeight: weight, fontSize: `var(--${key}-size)`, lineHeight: `var(--${key}-leading)` }}>
                {name}
              </span>
              {!compact && <CopyValue value={`--${key}-size`} />}
              <code>
                {size} / {leading}
              </code>
              {!compact && <code>{weight}</code>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function ShapeGuide({ samples, compact }: Props) {
  return (
    <section className={compact ? "lab-divider" : undefined}>
      {compact ? (
        <SectionTitle title="圆角" page="shape">
          <span>基准 {samples.px.radius} px</span>
        </SectionTitle>
      ) : (
        <SectionTitle title="圆角尺度">
          <CopyValue value="--radius">--radius · {samples.px.radius} px</CopyValue>
        </SectionTitle>
      )}
      <div className={compact ? "grid grid-cols-4 gap-2" : "lab-quad"}>
        {corners.map(([key, name]) => (
          <div className="grid justify-items-center gap-2 text-caption text-muted-foreground" key={key}>
            <div
              className={`grid w-full place-items-center border border-primary-border bg-primary-subtle font-mono text-label text-accent-foreground ${compact ? "h-10" : "h-24"}`}
              style={{ borderRadius: `var(--${key})` }}
            >
              {!compact && `${samples.px[key]} px`}
            </div>
            <span>
              {name}
              {compact && ` ${samples.px[key]}`}
            </span>
            {!compact && <CopyValue value={`--${key}`} />}
          </div>
        ))}
      </div>
      {!compact && (
        <div className="lab-divider">
          <SectionTitle title="阴影层级" />
          <div className="lab-quad rounded-panel bg-background p-4">
            {shadows.map(([key, label, Icon]) => (
              <div
                key={key}
                className="grid content-start justify-items-start gap-2 rounded-panel border bg-card px-3 py-5"
                style={{ boxShadow: `var(--${key})` }}
              >
                <Icon className="mb-2 size-icon-lg text-primary" aria-hidden />
                <h3 className="text-label font-medium">{label}</h3>
                <CopyValue value={`--${key}`} />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

const spacing = [
  [1, "图标与文字"],
  [2, "相邻控件"],
  [3, "表单字段"],
  [4, "内容分组"],
  [6, "页面边距"],
  [8, "章节间距"],
] as const;
const densities = [
  ["compact", "紧凑"],
  ["standard", "标准"],
  ["relaxed", "宽松"],
] as const;

export function SpacingGuide({ samples: { px }, compact }: Props) {
  if (compact) {
    const density = densities.find(([key]) => appearanceDensities[key].height === px["control-height"]);
    return (
      <section className="lab-divider">
        <SectionTitle title="间距与尺寸" page="space">
          {density && <span>{density[1]}密度</span>}
        </SectionTitle>
        <dl className="grid grid-cols-3 divide-x text-center">
          {(
            [
              ["control-height", "控件高度"],
              ["space-group", "分组间距"],
              ["space-inset", "内边距"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="grid gap-1">
              <dt className="text-caption text-muted-foreground">{label}</dt>
              <dd className="text-body font-medium tabular-nums">
                {px[key]} <span className="text-caption text-muted-foreground">px</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>
    );
  }
  return (
    <>
      <section>
        <SectionTitle title="间距尺度">
          <span>基础单位 {px.spacing} px</span>
        </SectionTitle>
        <div className="grid grid-cols-2 gap-3 @[430px]/lab:grid-cols-3 @[790px]/lab:grid-cols-6">
          {spacing.map(([count, label]) => (
            <div
              className="lab-sample grid justify-items-center gap-2 px-1! text-caption text-muted-foreground"
              key={count}
            >
              <div className="mb-2 flex items-center" aria-hidden>
                <i className="h-9 w-6 rounded-tag bg-primary-border" />
                <i className="h-1 bg-primary" style={{ width: px.spacing * count }} />
                <i className="h-9 w-6 rounded-tag bg-primary-border" />
              </div>
              <code className="text-label text-foreground">{px.spacing * count} px</code>
              {label}
            </div>
          ))}
        </div>
      </section>
      <section className="lab-divider">
        <SectionTitle title="控件高度">
          <CopyValue value="--control-height">--control-height · {px["control-height"]} px</CopyValue>
        </SectionTitle>
        {densities.map(([key, label]) => {
          const { gap, height, inset } = appearanceDensities[key];
          const active = height === px["control-height"];
          return (
            <div className="lab-density" key={key} data-active={active}>
              <span>
                {label}
                {active && (
                  <small className="ml-2 rounded-tag bg-primary-subtle px-1.5 py-0.5 text-caption text-accent-foreground">
                    当前
                  </small>
                )}
              </span>
              <span className="text-caption text-muted-foreground">
                分组 {gap} · 内边距 {inset} px
              </span>
              <code>{height} px</code>
              <span className="rounded-control border bg-card" style={{ height }} aria-hidden />
            </div>
          );
        })}
        <div className="lab-density">
          <span>触控</span>
          <CopyValue value="--touch-target" />
          <code>{px["touch-target"]} px</code>
          <span
            className="grid place-items-center rounded-control border border-dashed border-primary-border"
            style={{ height: px["touch-target"] }}
          >
            <span className="size-icon rounded-full bg-primary" />
          </span>
        </div>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
          <CopyValue value="--space-group">--space-group · {px["space-group"]} px</CopyValue>
          <CopyValue value="--space-inset">--space-inset · {px["space-inset"]} px</CopyValue>
        </div>
      </section>
      <section className="lab-divider">
        <SectionTitle title="图标" />
        <div className="lab-quad">
          {icons.map((key) => (
            <div key={key} className="lab-sample grid justify-items-start gap-2">
              <BookOpen aria-hidden size={px[key]} />
              <code>{px[key]} px</code>
              <CopyValue value={`--${key}`} />
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

export function MotionGuide({ samples: { motion, px } }: Props) {
  const [replay, setReplay] = useState(0);
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  return (
    <>
      <SectionTitle title="反馈与过渡">
        <Button variant="outline" size="sm" disabled={reduced} onClick={() => setReplay(replay + 1)}>
          <RotateCcw />
          播放示例
        </Button>
      </SectionTitle>
      <div className="grid gap-group @[510px]/lab:grid-cols-2">
        {(["fast", "base"] as const).map((speed) => (
          <div className="lab-sample" key={speed}>
            <div className="mb-2 flex justify-between gap-2">
              <h3 className="text-label font-semibold">{speed === "fast" ? "即时反馈" : "面板出现"}</h3>
              <code>{motion[speed]}</code>
            </div>
            <CopyValue value={`--motion-${speed}`} />
            <div className="grid min-h-32 place-items-center">
              <div className="lab-motion" key={replay} data-speed={speed} data-play={replay > 0 && !reduced}>
                {speed === "fast" ? (
                  <>
                    <Check aria-hidden />
                    已保存
                  </>
                ) : (
                  <>
                    <BookOpen aria-hidden />
                    知识库
                    <ChevronRight aria-hidden />
                  </>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="lab-divider">
        <SectionTitle title="标准缓动">
          <CopyValue value={motion.easing} />
        </SectionTitle>
        <SectionTitle title="减少动态效果">
          <span>跟随系统 · {reduced ? "已开启" : "未开启"}</span>
        </SectionTitle>
      </div>
      <div className="lab-divider">
        <SectionTitle title="键盘焦点">
          <span>
            {px["focus-ring-width"]} px · 外扩 {px["focus-ring-offset"]} px
          </span>
        </SectionTitle>
        <div className="flex flex-wrap items-center gap-5 p-2">
          <Button variant="outline" className="lab-focus" onClick={(event) => event.currentTarget.focus()}>
            焦点示例
          </Button>
          <CopyValue value="--ring" />
          <CopyValue value="--focus-ring-width" />
          <CopyValue value="--focus-ring-offset" />
        </div>
      </div>
    </>
  );
}
