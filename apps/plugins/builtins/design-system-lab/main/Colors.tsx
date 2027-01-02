import { useContext, useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import { SegmentedControl } from "design-system/components/segmented-control";
import { contrastRatio, primaryScale, type AppearanceMode } from "design-system/lib/appearance";
import { cn } from "design-system/lib/utils";
import { colorGroups, colors, feedback } from "./catalog";
import type { Pair, Samples } from "./samples";
import { CopyValue, Navigate, SectionTitle } from "./ui";

type PaletteProps = { pair: Pair; mode: AppearanceMode };

export function ColorRamp({ pair, mode, overview = false }: PaletteProps & { overview?: boolean }) {
  const navigate = useContext(Navigate);
  const anchor = mode === "light" ? 600 : 300;
  const [selected, setSelected] = useState<number>();
  const palette = primaryScale(pair.light.color.primary, pair.dark.color.primary);
  const [stop, hex] = palette.find(([n]) => n === (selected ?? anchor)) ?? palette[6];
  return (
    <section aria-label="主色色阶">
      <div className="lab-section-heading">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-body font-semibold">主题色</h2>
          <div aria-live="polite" className="inline-flex items-center gap-2">
            <span className="size-3 rounded-[3px]" style={{ backgroundColor: hex }} />
            <CopyValue value={hex.toUpperCase()}>
              {stop === anchor ? "--primary" : `色阶 ${stop}`} · {hex.toUpperCase()}
            </CopyValue>
          </div>
        </div>
        {overview ? (
          <button type="button" className="lab-link" onClick={() => navigate("colors")}>
            全部色彩
            <ChevronRight aria-hidden className="size-icon-sm" />
          </button>
        ) : (
          <span className="text-caption text-muted-foreground">浅色 600 · 深色 300</span>
        )}
      </div>
      <div role="group" aria-label="色阶取样" className="lab-ramp">
        {palette.map(([n, color]) => {
          const ink = contrastRatio(color, "#ffffff") > contrastRatio(color, "#000000") ? "white" : "black";
          const label = `${n === anchor ? "主色 · " : ""}色阶 ${n} ${color.toUpperCase()}`;
          return (
            <button
              type="button"
              key={n}
              onClick={() => setSelected(n)}
              aria-pressed={n === stop}
              aria-label={label}
              title={label}
              className="app-control-focus group grid cursor-pointer gap-2 rounded-control font-mono text-caption text-muted-foreground hover:text-primary aria-pressed:font-bold aria-pressed:text-primary"
            >
              <span className="lab-tone" style={{ backgroundColor: color }}>
                {n === stop && (
                  <span className="grid size-5 place-items-center rounded-full" style={{ backgroundColor: ink, color }}>
                    <Check className="size-icon-sm" aria-hidden strokeWidth={3} />
                  </span>
                )}
              </span>
              {n}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function FeedbackColors({ samples }: { samples: Samples }) {
  const { color } = samples;
  return (
    <div aria-label="状态色" className="mt-5 grid grid-cols-2 gap-x-3 gap-y-3 @[530px]/lab:grid-cols-4">
      {feedback.map(({ key, label, icon: Icon }) => (
        <div key={key} className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className="grid size-icon-xl place-items-center rounded-tag"
            style={{
              backgroundColor: color[key],
              color: color[`${key}-foreground`],
            }}
          >
            <Icon className="size-icon" aria-hidden />
          </span>
          <span className="text-label">{label}</span>
          <CopyValue value={color[key]} />
        </div>
      ))}
    </div>
  );
}

export function ColorGuide({ pair, mode }: PaletteProps) {
  const [group, setGroup] = useState<keyof typeof colorGroups>("action");
  return (
    <>
      <ColorRamp pair={pair} mode={mode} key={mode} />
      <section className="lab-divider">
        <SectionTitle title="语义色">
          <SegmentedControl size="sm" label="色彩用途" options={colorGroups} value={group} onChange={setGroup} />
        </SectionTitle>
        <p className="mb-3 text-caption text-muted-foreground">
          点击变量名或色值即可复制。组件优先使用语义变量，色阶用于取样。
        </p>
        <div className="lab-color-list" role="table" aria-label="语义色">
          <div role="row" className="lab-color-row text-caption text-muted-foreground">
            {["用途", "Token", "浅色", "深色"].map((col) => (
              <span role="columnheader" key={col}>
                {col}
              </span>
            ))}
          </div>
          {colors[group].map(([key, label]) => (
            <div role="row" key={key} className="lab-color-row text-label">
              <span role="cell">{label}</span>
              <span role="cell">
                <CopyValue value={`--${key}`} />
              </span>
              {(["light", "dark"] as const).map((scheme) => {
                const color = pair[scheme].color[key];
                const name = scheme === "light" ? "浅色" : "深色";
                return (
                  <span role="cell" key={scheme}>
                    <CopyValue
                      value={color}
                      label={`复制${label}${name}值 ${color}`}
                      className={cn("gap-2", mode === scheme && "text-foreground")}
                    >
                      <span
                        className="size-icon-lg shrink-0 rounded-tag border border-foreground/10"
                        style={{ backgroundColor: color }}
                      />
                      <span className="grid">
                        <span className="lab-mobile-label">{name}</span>
                        {color}
                      </span>
                    </CopyValue>
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
