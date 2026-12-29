import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "design-system/components/ui/table";

const usage = [
  { name: "Atlas Flash", role: "文本对话", requests: 3217, input: 6385, output: 1234 },
  { name: "Atlas Pro", role: "长文分析", requests: 1824, input: 9280, output: 1450 },
  { name: "Ember Chat", role: "文本对话", requests: 1340, input: 3251, output: 642 },
  { name: "Orion Vision", role: "图像理解", requests: 716, input: 4521, output: 913 },
  { name: "Lumen Code", role: "代码生成", requests: 563, input: 2890, output: 760 },
  { name: "Lumen Swift", role: "代码生成", requests: 497, input: 2156, output: 684 },
  { name: "Orion Mini", role: "图像理解", requests: 302, input: 1604, output: 390 },
  { name: "Ember Lite", role: "文本对话", requests: 118, input: 520, output: 101 },
];
const measures = ["requests", "input", "output"] as const;
const captions = { requests: "请求数", input: "输入", output: "输出" };
const format = (value: number) => value.toLocaleString("zh-CN");
const numberCell = "text-end tabular-nums @max-[25rem]/table:px-1 @max-[25rem]/table:last:pe-2";

export const Example = () => (
  <div className="grid w-full min-w-0 gap-group">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 className="text-[18px] font-semibold">模型用量</h3>
        <p className="mt-0.5 text-caption text-muted-foreground">全部模型 · 按请求数排序</p>
      </div>
      <span className="text-caption text-muted-foreground">12 月 22 日 – 12 月 28 日</span>
    </div>
    <div className="min-w-0 overflow-hidden rounded-control border">
      <Table className="@max-[25rem]/table:text-[12px]" aria-label="模型用量">
        <TableCaption>输入和输出按千 token 计，包含统计期间已停用的模型。</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="@max-[25rem]/table:ps-2">
              模型
            </TableHead>
            <TableHead scope="col" className="@max-[32rem]/table:hidden">
              用途
            </TableHead>
            {measures.map((key) => (
              <TableHead scope="col" key={key} className={numberCell}>
                {captions[key]}
                {key !== "requests" && <span className="@max-[25rem]/table:hidden"> (K)</span>}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {usage.map((row) => (
            <TableRow key={row.name}>
              <TableCell className="font-medium whitespace-normal @max-[25rem]/table:ps-2">{row.name}</TableCell>
              <TableCell className="text-muted-foreground @max-[32rem]/table:hidden">{row.role}</TableCell>
              {measures.map((key) => (
                <TableCell className={numberCell} key={key}>
                  {format(row[key])}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell className="@max-[25rem]/table:ps-2">合计</TableCell>
            <TableCell className="@max-[32rem]/table:hidden" />
            {measures.map((key) => (
              <TableCell className={numberCell} key={key}>
                {format(usage.reduce((sum, row) => sum + row[key], 0))}
              </TableCell>
            ))}
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  </div>
);
