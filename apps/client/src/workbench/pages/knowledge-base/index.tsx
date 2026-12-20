import { KnowledgeApp } from "@mewvis/knowledge-app";
import { useKnowledgeConnection } from "@/knowledge";
import { ConnectionManager } from "./connection-manager";

export function KnowledgeBasePage() {
  const connection = useKnowledgeConnection();

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
      <ConnectionManager connection={connection} />
      {connection.client && <KnowledgeApp knowledge={connection.client} />}
    </section>
  );
}
