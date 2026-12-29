import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Container, type ContainerProps } from "./container";

export type PageProps = ContainerProps & {
  header?: ReactNode;
  footer?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  /** Let a split view or canvas own its scroll area. */
  scroll?: "content" | "child";
  contentClassName?: string;
};

/** Page controls alignment and scrolling. The caller chooses which regions to render. */
export function Page({
  header,
  footer,
  aside,
  children,
  inset = true,
  scroll = "content",
  className,
  contentClassName,
  ...props
}: PageProps) {
  return (
    <Container
      data-slot="page-layout"
      data-inset={inset || undefined}
      inset={false}
      className={cn("@container/page flex h-full min-h-0 flex-col", className)}
      {...props}
    >
      {header}
      <div
        data-slot="page-content"
        className={cn(
          "min-h-0 min-w-0 flex-1",
          inset && "px-inset pb-group @max-[31.25rem]/page:px-3",
          scroll === "content" ? "overflow-auto overscroll-contain" : "overflow-hidden",
          contentClassName,
        )}
      >
        {aside ? (
          <div className="grid min-w-0 grid-cols-1 items-start gap-inset @min-[48rem]/page:grid-cols-[minmax(0,1fr)_minmax(15rem,28%)]">
            <div className="min-w-0">{children}</div>
            <aside data-slot="page-aside" className="min-w-0">
              {aside}
            </aside>
          </div>
        ) : (
          children
        )}
      </div>
      {footer && (
        <div data-slot="page-footer" className="shrink-0 border-t">
          {footer}
        </div>
      )}
    </Container>
  );
}

/** Existing edge-to-edge workspaces can keep their original default gutter. */
export function PageLayout({ inset = false, ...props }: PageLayoutProps) {
  return <Page inset={inset} {...props} />;
}

export type PageLayoutProps = PageProps;
