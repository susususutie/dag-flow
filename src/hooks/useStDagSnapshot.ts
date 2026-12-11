import { useSyncExternalStore } from "react";
import { useStDagStore } from "../contexts/StDagStoreContext.tsx";
import type { StDagSnapshot } from "../store/StDagStore.ts";

export default function useStDagSnapshot(): StDagSnapshot {
  const store = useStDagStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
