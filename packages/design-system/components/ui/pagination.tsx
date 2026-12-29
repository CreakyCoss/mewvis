import * as React from "react";

import { cn } from "../../lib/utils";
import { Button } from "./button";
import { ChevronLeftIcon, ChevronRightIcon, MoreHorizontalIcon } from "lucide-react";

function Pagination({ className, ...props }: React.ComponentProps<"nav">) {
  return (
    <nav
      role="navigation"
      aria-label="pagination"
      data-slot="pagination"
      className={cn("mx-auto flex w-full justify-center", className)}
      {...props}
    />
  );
}

function PaginationContent({ className, ...props }: React.ComponentProps<"ul">) {
  return <ul data-slot="pagination-content" className={cn("flex items-center gap-1", className)} {...props} />;
}

function PaginationItem({ ...props }: React.ComponentProps<"li">) {
  return <li data-slot="pagination-item" {...props} />;
}

type PaginationLinkProps = {
  isActive?: boolean;
} & Pick<React.ComponentProps<typeof Button>, "size"> &
  React.ComponentProps<"a">;

function PaginationLink({ className, isActive, size = "icon", ...props }: PaginationLinkProps) {
  return (
    <Button asChild variant={isActive ? "outline" : "ghost"} size={size} className={cn(className)}>
      <a aria-current={isActive ? "page" : undefined} data-slot="pagination-link" data-active={isActive} {...props} />
    </Button>
  );
}

function PaginationPrevious({
  className,
  text = "Previous",
  ...props
}: React.ComponentProps<typeof PaginationLink> & { text?: string }) {
  return (
    <PaginationLink aria-label="Go to previous page" size="default" className={cn("pl-2!", className)} {...props}>
      <ChevronLeftIcon data-icon="inline-start" />
      <span className="hidden sm:block">{text}</span>
    </PaginationLink>
  );
}

function PaginationNext({
  className,
  text = "Next",
  ...props
}: React.ComponentProps<typeof PaginationLink> & { text?: string }) {
  return (
    <PaginationLink aria-label="Go to next page" size="default" className={cn("pr-2!", className)} {...props}>
      <span className="hidden sm:block">{text}</span>
      <ChevronRightIcon data-icon="inline-end" />
    </PaginationLink>
  );
}

function PaginationEllipsis({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      aria-hidden
      data-slot="pagination-ellipsis"
      className={cn("flex size-9 items-center justify-center [&_svg:not([class*='size-'])]:size-4", className)}
      {...props}
    >
      <MoreHorizontalIcon />
      <span className="sr-only">More pages</span>
    </span>
  );
}

type PaginationControlsProps = {
  /** One-based page in the filtered result set. */
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  label?: string;
  className?: string;
};

/** Local or remote paging without changing the URL. Use PaginationLink for real links. */
function PaginationControls({
  page,
  pageSize,
  total,
  onPageChange,
  label = "分页",
  className,
}: PaginationControlsProps) {
  const count = Math.max(0, Math.floor(total));
  const size = Math.max(1, Math.floor(pageSize));
  const pages = Math.max(1, Math.ceil(count / size));
  const current = Math.min(pages, Math.max(1, Math.floor(page)));
  const first = Math.max(1, Math.min(current - 1, pages - 2));
  const buttons = Array.from({ length: Math.min(3, pages) }, (_, i) => first + i);
  const step = "pointer-coarse:size-(--touch-target)";

  return (
    <div className={cn("flex min-w-0 flex-wrap items-center justify-between gap-2", className)}>
      <output className="text-caption text-muted-foreground tabular-nums">
        {count > 0 && `${(current - 1) * size + 1}–${Math.min(current * size, count)} / `}共 {count} 条
      </output>
      {pages > 1 && (
        <Pagination aria-label={label} className="me-0 w-auto">
          <PaginationContent className="flex-wrap justify-end gap-0.5">
            <PaginationItem>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className={step}
                aria-label="上一页"
                disabled={current === 1}
                onClick={() => onPageChange(current - 1)}
              >
                <ChevronLeftIcon />
              </Button>
            </PaginationItem>
            {buttons.map((n) => (
              <PaginationItem key={n}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className={cn(
                    step,
                    "w-auto min-w-8 px-2 text-[13px] tabular-nums aria-[current=page]:bg-primary-subtle aria-[current=page]:text-primary",
                  )}
                  aria-current={n === current ? "page" : undefined}
                  aria-label={"第 " + n + " 页"}
                  onClick={() => {
                    if (n !== current) onPageChange(n);
                  }}
                >
                  {n}
                </Button>
              </PaginationItem>
            ))}
            <PaginationItem>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className={step}
                aria-label="下一页"
                disabled={current === pages}
                onClick={() => onPageChange(current + 1)}
              >
                <ChevronRightIcon />
              </Button>
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}
    </div>
  );
}

export {
  Pagination,
  PaginationControls,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
};
