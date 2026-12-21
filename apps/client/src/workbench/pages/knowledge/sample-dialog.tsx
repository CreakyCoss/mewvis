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
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>示例知识库</DialogTitle>
          <DialogDescription>
            搜索示例文档，选择结果查看原文。仅在当前页面体验，不会创建连接或保存资料。
          </DialogDescription>
        </DialogHeader>
        <KnowledgeSample />
      </DialogContent>
    </Dialog>
  );
}
