import { useEffect, useState } from "react";
import { knowledgeDirectory, type Directory } from "@/knowledge/retrieval";

export function useAgentKnowledgeDirectory(open: boolean) {
  const [directory, setDirectory] = useState<Directory>();
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!open) {
      setDirectory(undefined);
      return;
    }
    let current = true;
    void knowledgeDirectory().then((next) => {
      if (current) setDirectory(next);
    });
    return () => {
      current = false;
    };
  }, [open, refresh]);

  return (
    directory && {
      options: directory.targets.map((target) => target.option),
      notice: directory.notice,
      onRefresh: () => setRefresh((value) => value + 1),
    }
  );
}
