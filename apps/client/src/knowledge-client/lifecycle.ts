import { invoke, listen } from "@/transport";
import type { KnowledgeServiceStatus } from "./settings";
import { applyServiceStatus, closeKnowledgeClient, refreshKnowledgeClient } from "./runtime";

export async function controlKnowledgeService(action: "start" | "stop" | "restart") {
  applyServiceStatus(await invoke<KnowledgeServiceStatus>(action + "_knowledge_service"));
}

export function mountKnowledgeClient() {
  let active = true;
  const refresh = () => {
    if (active) void refreshKnowledgeClient();
  };
  const unsubscribe = listen("knowledge_service_changed", refresh).catch(() => undefined);
  refresh();
  const restore = (event: PageTransitionEvent) => {
    if (event.persisted) refresh();
  };
  window.addEventListener("pagehide", closeKnowledgeClient);
  window.addEventListener("pageshow", restore);
  return () => {
    active = false;
    window.removeEventListener("pagehide", closeKnowledgeClient);
    window.removeEventListener("pageshow", restore);
    void unsubscribe.then((stop) => stop?.());
    closeKnowledgeClient();
  };
}
