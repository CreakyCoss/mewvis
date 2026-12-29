import { useState } from "react";
import { SegmentedControl } from "design-system/components/segmented-control";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type TableDensity,
} from "design-system/components/ui/table";

const files = [
  ["产品需求与设计规范.md", "林夏", "12 KB"],
  ["客户访谈记录与体验问题优先级汇总（第二轮）.pdf", "周远", "2.6 MB"],
  ["工作区结构.json", "安然", "896 B"],
  ["团队协作说明.md", "林夏", "8 KB"],
] as const;

export const Example = () => {
  const [density, setDensity] = useState<TableDensity>("default");
  return (
    <div className="grid w-full min-w-0 justify-items-start gap-group">
      <SegmentedControl
        label="表格密度"
        size="sm"
        value={density}
        onChange={setDensity}
        options={{ compact: "紧凑", default: "标准", comfortable: "宽松" }}
      />
      <Table density={density} aria-label="共享文件">
        <TableHeader>
          <TableRow>
            <TableHead scope="col">文件名</TableHead>
            <TableHead scope="col" className="@max-[23rem]/table:hidden">
              上传者
            </TableHead>
            <TableHead scope="col" className="text-end">
              大小
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {files.map(([name, author, size]) => (
            <TableRow key={name}>
              <TableCell className="whitespace-normal wrap-anywhere">{name}</TableCell>
              <TableCell className="@max-[23rem]/table:hidden">{author}</TableCell>
              <TableCell className="text-end tabular-nums">{size}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};
