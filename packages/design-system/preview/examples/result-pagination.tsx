import { useState } from "react";
import { NativeSelect } from "design-system/components/ui/native-select";
import { PaginationControls } from "design-system/components/ui/pagination";

const files = Array.from({ length: 23 }, (_, index) => "项目周报 · 第 " + (23 - index) + " 期");

export const Example = () => {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(3);
  return (
    <div className="grid w-full gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-body font-semibold">历史周报</h3>
        <NativeSelect
          size="sm"
          aria-label="每页条数"
          value={size}
          onChange={(event) => {
            setSize(Number(event.target.value));
            setPage(1);
          }}
        >
          {[3, 5, 10].map((count) => (
            <option value={count} key={count}>
              每页 {count} 条
            </option>
          ))}
        </NativeSelect>
      </div>
      <ul className="divide-y border-y text-label">
        {files.slice((page - 1) * size, page * size).map((file) => (
          <li className="py-3" key={file}>
            {file}
          </li>
        ))}
      </ul>
      <PaginationControls label="周报分页" page={page} pageSize={size} total={files.length} onPageChange={setPage} />
    </div>
  );
};
