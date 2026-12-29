import { useState } from "react";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationPrevious,
  PaginationNext,
} from "design-system/components/ui/pagination";

export const Example = () => {
  const [page, setPage] = useState(1);
  const target = (index: number) => {
    const disabled = index < 1 || index > 3;
    return {
      href: disabled ? undefined : "?page=" + index,
      "aria-disabled": disabled,
      className: "aria-disabled:opacity-40",
      onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
        event.preventDefault();
        if (!disabled) setPage(index);
      },
    };
  };
  return (
    <div className="grid w-full gap-3">
      <Pagination aria-label="笔记分页">
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious {...target(page - 1)} aria-label="上一页" text="上一页" />
          </PaginationItem>
          {[1, 2, 3].map((n) => (
            <PaginationItem key={n}>
              <PaginationLink {...target(n)} aria-label={"第 " + n + " 页"} isActive={n === page}>
                {n}
              </PaginationLink>
            </PaginationItem>
          ))}
          <PaginationItem>
            <PaginationNext {...target(page + 1)} aria-label="下一页" text="下一页" />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
      <output className="text-center text-caption text-muted-foreground">第 {page} 页，共 3 页</output>
    </div>
  );
};
