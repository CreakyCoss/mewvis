import { BookOpen } from "lucide-react";
import { KnowledgeSample } from "@mewvis/knowledge-app";
import { Button } from "design-system/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "design-system/components/ui/dialog";

export function KnowledgeSampleDialog({ compact = false }: { compact?: boolean }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className={compact ? "text-xs" : undefined} aria-label="体验示例知识库">
          <BookOpen />
          {compact ? "体验示例" : "体验示例知识库"}
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-4 overflow-y-auto sm:max-w-[52rem]">
        <DialogHeader>
          <DialogTitle>示例知识库</DialogTitle>
          <DialogDescription>
            输入问题或关键词，选择匹配的文档查看原文。示例仅在本页检索，不会创建连接或保存资料。
          </DialogDescription>
        </DialogHeader>
        <KnowledgeSample />
      </DialogContent>
    </Dialog>
  );
}
