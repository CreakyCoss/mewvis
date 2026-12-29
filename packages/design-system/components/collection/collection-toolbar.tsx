import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";

type CollectionToolbarProps = ComponentProps<"div"> & {
  search?: ReactNode;
  actions?: ReactNode;
};

/** Keep the query and filters together. Action buttons align to the end on wide rows. */
export function CollectionToolbar({ search, actions, children, className, ...props }: CollectionToolbarProps) {
  return (
    <div role="group" data-slot="collection-toolbar" className={cn("@container/toolbar min-w-0", className)} {...props}>
      <div className="flex flex-wrap items-center gap-2 @max-[24rem]/toolbar:gap-x-[3px] @max-[30rem]/toolbar:[&_[data-slot=segmented-control]_label]:px-[5px] @xl/toolbar:gap-3">
        {search && <div className="min-w-0 basis-full @xl/toolbar:flex-1 @xl/toolbar:basis-40">{search}</div>}
        {children}
        {actions && <div className="ml-auto flex min-w-0 flex-wrap items-center gap-1">{actions}</div>}
      </div>
    </div>
  );
}
