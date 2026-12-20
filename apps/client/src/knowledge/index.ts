import { useSyncExternalStore } from "react";
import { knowledgeConnection } from "./connection";

export { getKnowledgeClient, knowledgeError, testConnection } from "./connection";
export type { KnowledgeServiceStatus, KnowledgeSettings } from "./service";

export function useKnowledgeConnection() {
  const { subscribe, getSnapshot, refresh, save, control } = knowledgeConnection;
  const state = useSyncExternalStore(subscribe, getSnapshot);
  return { ...state, refresh, save, control };
}

export type KnowledgeServiceConnection = ReturnType<typeof useKnowledgeConnection>;
