import { ArrowUpRight, Columns2, LayoutGrid, List, SlidersHorizontal } from "lucide-react";
import { Grid } from "design-system/components/layout/grid";
import { layoutPatterns } from "../patterns/catalog";
import type { LabNavigation } from "../useLabNavigation";

const icons = { applications: List, agents: LayoutGrid, appearance: SlidersHorizontal, models: Columns2 };

export function LayoutLinks({ navigate }: Pick<LabNavigation, "navigate">) {
  return (
    <section className="mt-10 grid gap-group" aria-label="页面范例">
      <div className="grid gap-1">
        <h2 className="text-body font-semibold">页面范例</h2>
        <p className="text-label text-muted-foreground">查看完整页面，切到代码可以复制布局用法。</p>
      </div>
      <Grid columns={4} minColumnWidth="12rem">
        {layoutPatterns.map(({ id, title, scene }) => {
          const Icon = icons[id];
          return (
            <button
              type="button"
              key={id}
              className="app-control-focus flex min-h-20 cursor-pointer items-center gap-3 rounded-panel border px-4 text-left hover:border-primary-border hover:bg-primary-subtle"
              onClick={() => navigate("patterns", id)}
            >
              <Icon aria-hidden className="size-icon-lg shrink-0 text-primary" />
              <span className="grid gap-0.5">
                <span className="text-label font-medium">{title}</span>
                <span className="text-caption text-muted-foreground">{scene}</span>
              </span>
              <ArrowUpRight aria-hidden className="ms-auto size-icon text-muted-foreground" />
            </button>
          );
        })}
      </Grid>
    </section>
  );
}
