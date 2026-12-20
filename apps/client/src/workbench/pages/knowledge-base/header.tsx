import { Link2, Monitor } from "lucide-react";
import type { ReactNode } from "react";

interface KnowledgeBaseHeaderProps {
  managed: boolean;
  address: string;
  children?: ReactNode;
}

export function KnowledgeBaseHeader({ managed, address, children }: KnowledgeBaseHeaderProps) {
  const Icon = managed ? Monitor : Link2;

  return (
    <header
      aria-label="知识库服务"
      className="flex h-12 shrink-0 items-center gap-2 border-b px-3 text-[13px] sm:gap-3 sm:px-5"
    >
      <span className="flex shrink-0 items-center gap-2 font-medium">
        <Icon className="size-4" />
        {managed ? "本地托管" : "已有服务"}
      </span>
      <span
        role="status"
        className="flex shrink-0 items-center gap-1.5 rounded-full bg-success-subtle px-2.5 py-1 text-xs font-medium text-success"
      >
        <span className="size-1.5 rounded-full bg-current" />
        已连接
      </span>
      <span
        title={address}
        className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground select-text max-[540px]:invisible"
      >
        {address}
      </span>
      {children}
    </header>
  );
}
