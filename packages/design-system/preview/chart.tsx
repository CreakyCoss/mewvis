import { Bar, BarChart, XAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "../components/ui/chart";

const weekly = [5, 8, 4, 9, 12, 3, 7].map((count, index) => ({ day: "周" + "一二三四五六日"[index], count }));

export function ChartPreview() {
  return (
    <div className="w-full">
      <p className="mb-2 text-caption text-muted-foreground">
        本周新增笔记 · {weekly.reduce((sum, item) => sum + item.count, 0)} 篇
      </p>
      <ChartContainer
        className="aspect-auto h-40 w-full"
        config={{ count: { label: "笔记", color: "var(--chart-1)" } }}
      >
        <BarChart data={weekly} margin={{ left: 0, right: 0, top: 6, bottom: 0 }} aria-label="本周每日新增笔记数量">
          <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} minTickGap={2} />
          <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
          <Bar
            dataKey="count"
            fill="var(--color-count)"
            radius={[4, 4, 0, 0]}
            maxBarSize={32}
            isAnimationActive={false}
          />
        </BarChart>
      </ChartContainer>
    </div>
  );
}
