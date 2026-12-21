import { KnowledgeSampleDialog } from "./sample-dialog";
import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { Button } from "design-system/components/ui/button";

interface KnowledgeBaseStatusProps {
  managed: boolean;
  address: string;
  children: ReactNode;
  openExternal: (() => void) | undefined;
}

export function KnowledgeBaseStatus({ managed, address, children, openExternal }: KnowledgeBaseStatusProps) {
  return (
    <footer
      aria-label="知识库服务"
      className="flex h-[33px] shrink-0 items-center gap-1 border-t bg-background pr-2 pl-[18px] text-xs text-muted-foreground"
    >
      <span role="status" title={address} className="mr-auto flex min-w-0 items-center gap-2">
        <span className="size-1.5 shrink-0 rounded-full bg-success" />
        <span className="truncate">{managed ? "本地服务已连接" : "已有服务已连接"}</span>
      </span>
      <KnowledgeSampleDialog compact />
      {openExternal && (
        <Button variant="ghost" size="sm" className="text-xs" onClick={openExternal}>
          <ExternalLink />
          <span className="@max-[440px]:sr-only">独立打开</span>
        </Button>
      )}
      {children}
    </footer>
  );
}
